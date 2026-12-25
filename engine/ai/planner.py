import re
import unicodedata


def plan(text):
    text = unicodedata.normalize("NFKD", text.lower().replace("ı", "i"))
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    operations = []
    unit = r"(\d+(?:[.,]\d+)?)\s*(?:saniye\w*|seconds?\b|secs?\b|s\b)"
    for clause in re.split(r"\s*(?:;|\n|\bve\b|\band\b)\s*", text):
        if not clause.strip():
            continue
        match = re.search(unit, clause)
        count = float(match[1].replace(",", ".")) if match else None
        span = re.search(r"(\d+(?::\d{1,2})?(?:[.,]\d+)?)\s*(?:-|–|—|\bto\b)\s*(\d+(?::\d{1,2})?(?:[.,]\d+)?)", clause)
        captions = re.search(r"altyazi|subtitle|caption", clause)
        silence = re.search(r"sessizli|bosluk|silence|dead air", clause)
        profile = re.search(r"tiktok|reels|shorts|dikey|vertical|square|kare", clause)
        remove = re.search(r"\bilk\b|\bfirst\b|\blast\b|\bson\b", clause)
        keep = re.search(r"indir|kisalt|\btrim\b|shorten|\bkeep\b|\bonly\b", clause)
        if re.search(r"\b(?:three|uc|[2-9])\s+(?:tane\s+)?shorts\b|highlight|zoom|yakinlastir|muzik|music|intro|filtre|filter", clause):
            raise ValueError("Unsupported command in V0.1.")
        # Recognize several independent operations in one clause.
        if captions:
            language = "tr" if re.search(r"turkce|turkish", clause) else "en" if re.search(r"ingilizce|english", clause) else "auto"
            operations.append({"type": "captions", "language": language})
        if silence:
            operations.append({"type": "silence"})
        if profile:
            name = profile[0]
            operations.append({"type": "profile", "profile": {"vertical": "tiktok", "dikey": "tiktok", "square": "square", "kare": "square"}.get(name, name)})
        if span and re.search(r"sil|remove|delete|keep|trim|kes|al\b", clause):
            def seconds(value):
                parts = [float(p.replace(",", ".")) for p in value.split(":")]
                return parts[-1] + (60 * parts[0] if len(parts) == 2 else 0)
            operations.append({"type": "removeRange" if re.search(r"sil|remove|delete", clause) else "keepRange",
                               "start": seconds(span[1]), "end": seconds(span[2])})
        elif count is not None and remove and re.search(r"sil|remove|delete|drop|at\b|kes", clause):
            operations.append({"type": "removeLast" if remove[0] in ("last", "son") else "removeFirst", "seconds": count})
        elif count is not None and keep:
            operations.append({"type": "limit", "seconds": count})
        elif not (captions or silence or profile):
            raise ValueError("Unsupported command in V0.1.")
    if not operations:
        raise ValueError("Unsupported command in V0.1.")
    return {"version": 1, "operations": operations}
