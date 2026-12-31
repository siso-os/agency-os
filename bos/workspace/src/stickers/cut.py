"""Run with Python and Pillow. Paths traced on the kit portraits at 160px wide."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageOps
here = Path(__file__).resolve().parent
src = here.parents[2] / "src"
out = here / "paper"
out.mkdir(exist_ok=True)

def cut(file, width, path, name):
    im = Image.open(file).convert('RGBA')
    mask = Image.new('L', im.size)
    pts = [round(int(x)*im.width/width) for x in path.split()]
    ImageDraw.Draw(mask).polygon(pts, fill=255)
    im.putalpha(mask)
    save(im, name)

def save(im, name):
    im = im.crop(im.getbbox())
    im.thumbnail((198,198), Image.Resampling.LANCZOS)
    im = ImageOps.expand(im,12)
    edge = im.getchannel('A').point(lambda v: 255 if v>85 else 0).filter(ImageFilter.MaxFilter(17)).filter(ImageFilter.GaussianBlur(3)).point(lambda v: max(0,min(255,(v-100)*5)))
    paper = Image.new('RGBA',im.size,'#fffdf6')
    paper.putalpha(edge)
    paper.alpha_composite(im)
    paper.save(out/(name+'.webp'),quality=88)

# Each cut follows the hairline and ends in a short curved bust.
portraits = {
 'accountant':'40 31 51 12 70 4 90 4 106 12 118 28 116 72 108 83 108 101',
 'chef':'40 31 55 11 78 5 97 9 101 15 110 16 121 29 119 52 112 76 102 95 103 106',
 'designer':'26 65 33 54 34 39 47 17 62 6 89 2 97 10 109 12 118 25 121 40 130 53 122 66 124 80 114 94 105 91 105 106',
 'driver':'42 58 40 35 47 14 62 4 82 1 100 6 114 32 111 64 105 84 101 97',
 'florist':'44 47 46 22 62 7 68 1 95 1 103 13 114 23 119 44 111 60 108 72 101 87 103 96',
 'lawyer':'39 50 44 30 62 9 78 3 99 8 112 22 119 51 113 74 103 86 104 101',
 'mechanic':'42 45 45 27 40 33 44 16 56 6 81 3 97 13 99 19 110 31 112 53 106 80 100 99',
 'nurse':'40 52 46 28 61 10 78 3 95 7 112 21 120 46 111 67 104 89 106 107',
 'sound-engineer':'36 56 40 30 51 18 73 4 91 9 105 15 123 38 116 69 107 87 107 111',
 'warehouse-lead':'44 35 54 16 76 7 97 9 111 20 116 36 111 72 107 88 111 98'
}
for name,path in portraits.items():
    cut(src/'pictures'/('person-'+name+'.webp'),160,path+' 119 107 143 119 149 127 133 140 108 149 80 152 49 149 25 139 11 128 18 119 48 107 56 99 56 91 46 76','person-'+name)

# Keep the original highlights and the moulded edges of the clay.
colours = ['#e99046','#49a690','#bc81cb','#649dd9','#db6056','#e8ae45']
for n,file in enumerate(sorted((src/'scenery/clay').glob('*.webp'))):
    if file.stem.endswith('-mask'): continue
    im = Image.open(file).convert('RGBA')
    hue = {'handshake':'#60a4df','flame':'#e95751','magnifier':'#9578ce','gift':'#f4a637'}.get(file.stem, colours[n%len(colours)])
    tone = ImageOps.colorize(im.convert('L'),'#28152c','#fff7eb',hue,midpoint=185)
    tone.putalpha(im.getchannel('A'))
    save(tone,file.stem)
