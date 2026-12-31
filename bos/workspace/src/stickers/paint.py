"""Cut the approved chat paintings from their white sheet. Run with the art directory."""
from pathlib import Path
import sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageOps

out = Path(__file__).parent / 'paper'
def painted(path):
    image = Image.open(path).convert('RGB')
    image.thumbnail((480,480), Image.Resampling.LANCZOS)
    # Only white connected to the sheet is discarded. Keep the teeth, eyes and paper highlights.
    r,g,b = image.split()
    l = ImageChops.darker(ImageChops.darker(r,g),b)
    outer = ImageOps.expand(l.point(lambda v: 255 if v>234 else 0),1,fill=255)
    ImageDraw.floodfill(outer,(0,0),128)
    mask = ImageOps.crop(outer,1).point(lambda v: 0 if v==128 else 255)
    mask = mask.filter(ImageFilter.MedianFilter(3))
    image.putalpha(mask)
    image = image.crop(mask.getbbox())
    animal = path.parent.name == 'animals'
    edge = 198 if animal else 128
    image.thumbnail((edge,edge),Image.Resampling.LANCZOS)
    if animal:
        image = ImageOps.expand(image,12)
        edge = image.getchannel('A').filter(ImageFilter.MaxFilter(17)).filter(ImageFilter.GaussianBlur(3)).point(lambda v:max(0,min(255,(v-100)*5)))
        paper = Image.new('RGBA',image.size,'#fffef9')
        paper.putalpha(edge)
        paper.alpha_composite(image)
        image = paper
    image.save(out/(('' if animal else 'answer-')+path.stem+'.webp'),quality=91,method=6)

for folder in ['animals','answers']:
    for path in sorted((Path(sys.argv[1])/folder).glob('*.png')):
        name = ('' if folder == 'animals' else 'answer-')+path.stem+'.webp'
        if not (out/name).exists() or path.stat().st_mtime > (out/name).stat().st_mtime:
            painted(path)
