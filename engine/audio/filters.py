def clip_audio(index, seconds):
    fade = min(0.025, seconds / 4)
    source = f"[0:{index}]" if index is not None else "anullsrc=r=48000:cl=stereo,"
    return (f"{source}aresample=48000,aformat=channel_layouts=stereo,asetpts=PTS-STARTPTS,"
            f"apad,atrim=duration={seconds:.6f},afade=t=in:d={fade:.6f},"
            f"afade=t=out:st={seconds-fade:.6f}:d={fade:.6f}[a]")
