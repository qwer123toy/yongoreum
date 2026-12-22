# 화면에 쓰는 글자만 골라 글꼴을 줄인다. 화면의 글을 고친 뒤에 돌린다
#
#   pip install fonttools brotli
#   python tools/fonts.py 원본폴더            # 화면 글꼴
#   python tools/fonts.py 원본폴더 --names    # 이름 새기기용 한글 전체까지
#
# 원본폴더에는 구글 폰트에서 받은 Hahmlet.ttf, SongMyung.ttf, NotoSerifKR.ttf 를 이 이름으로 둔다
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

sys.stdout.reconfigure(encoding='utf-8')
if len(sys.argv) < 2:
    sys.exit('원본 글꼴이 든 폴더를 적어 주세요: python tools/fonts.py 원본폴더 [--names]')
ROOT, SOURCE = Path(__file__).resolve().parent.parent, Path(sys.argv[1])
OUT = ROOT / 'assets/fonts'


def read(path):
    return path.read_text(encoding='utf-8')


def weight(name, value):
    return instancer.instantiateVariableFont(TTFont(SOURCE / name), {'wght': value})


def save(font, chars, path, features=('kern', 'vert', 'vrt2', 'mark'), names=(0, 1, 2, 3, 4, 5, 6, 13, 14)):
    o = subset.Options(flavor='woff2', hinting=False, desubroutinize=True, notdef_outline=True)
    o.layout_features, o.name_IDs, o.drop_tables = list(features), list(names), [*o.drop_tables, 'DSIG']
    s = subset.Subsetter(o)
    s.populate(unicodes=[ord(c) for c in chars])
    s.subset(font)
    path.parent.mkdir(parents=True, exist_ok=True)
    subset.save_font(font, str(path), o)
    print(f'{path.relative_to(ROOT).as_posix()}  {len(chars)}자  {path.stat().st_size:,}바이트')


sources = [ROOT / 'index.html', *(ROOT / 'css').glob('*.css'), *(p for p in (ROOT / 'js').rglob('*.js') if 'lib' not in p.parts)]
chars = {c for p in sources for c in read(p) if ord(c) >= 0x20} | {chr(c) for c in range(0x20, 0x7F)} | set('…·‘’“”—–×°〔〕『』「」')
save(weight('Hahmlet.ttf', 400), chars, OUT / 'hahmlet-400.woff2')
save(weight('Hahmlet.ttf', 700), chars, OUT / 'hahmlet-700.woff2')
save(TTFont(SOURCE / 'SongMyung.ttf'), chars, OUT / 'songmyung.woff2')

# 한자와 낫표는 두 글꼴에 없어 Noto Serif KR 에서 가져온다
han = {c for c in read(ROOT / 'js/data/stars.js') if '\u4e00' <= c <= '\u9fff'} | set('宿「」『』')
save(weight('NotoSerifKR.ttf', 450), han, OUT / 'hanja.woff2', ('vert', 'vrt2'), (0, 13, 14))

if '--names' in sys.argv:
    # 자주 쓰는 음절끼리 묶으면 이름 하나에 한두 묶음만 받는다: KS X 1001 의 2350자를 먼저, 나머지는 차례로 묶는다
    common = [bytes([a, b]).decode('euc-kr') for a in range(0xB0, 0xC9) for b in range(0xA1, 0xFF)]
    rest = [chr(c) for c in range(0xAC00, 0xD7A4) if chr(c) not in set(common)]
    latin = [chr(c) for c in range(0x20, 0x7F)] + list('·…♥★☆♡') + [chr(c) for c in range(0x3131, 0x3164)]
    groups = [latin, *(common[i:i + 118] for i in range(0, len(common), 118)), *(rest[i:i + 420] for i in range(0, len(rest), 420))]
    rules = ['/* 이름을 새길 때만 부르는 한글 전체. 쓰는 음절이 든 묶음만 내려받는다 */']
    for i, group in enumerate(groups):
        save(weight('Hahmlet.ttf', 800), group, OUT / f'name/{i}.woff2')
        runs = []
        for c in sorted(map(ord, group)):
            if runs and runs[-1][1] == c - 1:
                runs[-1][1] = c
            else:
                runs.append([c, c])
        span = ','.join(f'U+{a:X}' if a == b else f'U+{a:X}-{b:X}' for a, b in runs)
        rules.append(f"@font-face{{font-family:Carve;src:url(../assets/fonts/name/{i}.woff2) format('woff2');font-weight:800;unicode-range:{span}}}")
    (ROOT / 'css/name-font.css').write_text('\n'.join(rules) + '\n', encoding='utf-8', newline='\n')
