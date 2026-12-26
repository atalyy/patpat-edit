"""Draw an original procedural landscape for the synthetic editing fixture."""
import math
from pathlib import Path
import sys


def blend(a, b, value):
    return tuple(int(first + (second-first)*value) for first, second in zip(a, b))


def skyline(x, center, width, height, floor):
    side = max(0, 1 - abs(x-center)/width)
    return floor - height * side + math.sin(x*41)*.012 + math.sin(x*134)*.008


def render(path):
    width, height = 960, 540
    pixels = bytearray()
    layers = [
        ((129, 85, 128), .68, .43, .36, .80),
        ((94, 66, 116), .28, .37, .38, .83),
        ((61, 49, 89), .48, .33, .32, .94),
        ((36, 33, 59), .88, .47, .20, .99),
    ]
    for row in range(height):
        y = row / height
        for column in range(width):
            x = column / width
            tint = min(1, y*1.38 + .08*math.cos((x-.56)*4))
            color = blend((33, 29, 68), (251, 148, 125), max(0,tint))
            moon = math.hypot((x-.58)*1.78,y-.39)
            if moon < .142:
                factor = min(1,(.142-moon)*height)
                color = blend(color,blend((255,204,154),(241,111,136),y),factor)
            if (row * 3571 + column * 557) % 5101 == 0 and y < .36:
                color = (202, 185, 222)
            for shade, center, wide, peak, floor in layers:
                edge = skyline(x,center,wide,peak,floor)
                if y > edge:
                    color = blend(color,shade,min(1,(y-edge)*height))
            if y > .91 + .009*math.sin(x*17):
                ripple = .5+.5*math.sin(row*3.6+math.sin(x*20)*2)
                color = blend((27, 25, 45),(115,66,113),.15+ripple*.22+max(0,.08-abs(x-.58)))
            grain = ((column * 179 + row * 349) % 17 - 8) * .34
            pixels.extend(max(0,min(255,round(c+grain))) for c in color)
    Path(path).write_bytes(f"P6\n{width} {height}\n255\n".encode("ascii")+pixels)


if __name__ == "__main__":
    render(sys.argv[1])
