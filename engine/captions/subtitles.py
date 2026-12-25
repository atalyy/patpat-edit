def stamp(value, separator):
    value = max(0, round(value * 1000))
    secs, ms = divmod(value, 1000)
    mins, sec = divmod(secs, 60)
    hour, minute = divmod(mins, 60)
    return f"{hour:02}:{minute:02}:{sec:02}{separator}{ms:03}"


def srt(captions, vtt=False):
    separator = "." if vtt else ","
    header = "WEBVTT\n\n" if vtt else ""
    return header + "\n\n".join(
        f"{i}\n{stamp(c['start'], separator)} --> {stamp(c['end'], separator)}\n"
        + (c["text"].replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;") if vtt
           else c["text"].replace("<", "‹").replace(">", "›").replace("{", "｛").replace("}", "｝").replace("\\", "＼"))
        for i, c in enumerate(captions, 1)
    ) + "\n"
