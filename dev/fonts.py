"""把用到的字从 OFL 字体里切出来，内嵌成 css（双击 index.html 也能用）。
用法：python dev/fonts.py <含 MaShanZheng/ZhiMangXing 的目录> [NotoSerifSC-VF.ttf]"""
import sys, glob, base64, os, io
from fontTools import subset, ttLib
from fontTools.varLib import instancer
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = sys.argv[1]
serif = sys.argv[2] if len(sys.argv) > 2 else r'C:\Windows\Fonts\NotoSerifSC-VF.ttf'
text = ''.join(open(f, encoding='utf8').read() for f in glob.glob(root + '/js/*.js') + [root + '/index.html'] if 'three.min' not in f)
chars = ''.join(sorted({c for c in text if ord(c) > 0x2000} | {chr(i) for i in range(32, 127)} | set('〇零一二三四五六七八九十百千万两斤钱初廿卅正冬腊月日年甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥')))
print(len(chars), 'chars')
out = []
def do(path, fam, wght=None):
    f = ttLib.TTFont(path)
    if wght: f = instancer.instantiateVariableFont(f, {'wght': wght})
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['vert', 'vrt2', 'kern']; o.hinting = False; o.desubroutinize = True
    s = subset.Subsetter(o); s.populate(text=chars); s.subset(f)
    b = io.BytesIO(); f.flavor = 'woff2'; f.save(b)
    miss = [c for c in chars if ord(c) > 0x3400 and ord(c) not in f.getBestCmap()]
    print(fam, len(b.getvalue()) // 1024, 'KB', '缺字:', ''.join(miss))
    out.append("@font-face{font-family:'%s';font-display:block;src:url(data:font/woff2;base64,%s) format('woff2')}" % (fam, base64.b64encode(b.getvalue()).decode()))
do(os.path.join(src, 'ZhiMangXing-Regular.ttf'), 'YG Xing')
do(os.path.join(src, 'MaShanZheng-Regular.ttf'), 'YG Kai')
do(serif, 'YG Song', 420)
open(root + '/fonts/fonts.css', 'w', encoding='utf8').write('\n'.join(out))
