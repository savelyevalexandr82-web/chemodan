"""Сборка: python3 build.py
dist/Chemodan.html — одним файлом для просмотра, голос берётся из интернета.
dist/chemodan.js   — для Тильды, картинки и голос берёт из dist рядом с собой."""
from pathlib import Path as P
import base64, json, re, shutil

R = P(__file__).resolve().parent
S = R / 'src'
D = R / 'dist'
D.mkdir(exist_ok=True)
MIME = {'webp': 'image/webp', 'png': 'image/png', 'mp3': 'audio/mpeg', 'woff': 'font/woff'}


def uri(f):
    return 'data:' + MIME[f.split('.')[-1]] + ';base64,' + base64.b64encode((S / f).read_bytes()).decode()


s = (S / 'base.html').read_text()
for n in ['cg', 'style']:
    assert '/*' + n + '.css*/' in s
    s = s.replace('/*' + n + '.css*/', (S / (n + '.css')).read_text())
s = s.replace('playfair.woff', uri('playfair.woff'))
s = s.replace('/*SND*/{}', json.dumps({n: uri('snd/' + n + '.mp3') for n in ['Move', 'Capture', 'Error', 'Confirmation']}))
for n in ['pieces', 'cg', 'engine', 'content', 'traps', 'games', 'app', 'duel']:
    t = '<script src="' + n + '.js"></script>'
    assert t in s, n
    s = s.replace(t, '<script>' + (S / (n + '.js')).read_text() + '</script>')

assert '<script src=' not in s, 'не все скрипты собраны'
IMG = ['case.webp', 'lid.webp', 'map.png', 'author.webp']
CARDS = ['ha', 'krasivo', 'palec', 'oy', 'hm']
FX = {'ded': 'fx/ded.webp', 'rad': 'fx/ded-rad.webp'} | {'k_' + n: 'fx/kart-' + n + '.webp' for n in CARDS}
(S / 'voice').mkdir(exist_ok=True)
SPOKEN = re.search(r'SPOKEN = `([^`]+)`', (S / 'content.js').read_text())[1].split()
VOICE = [v for v in SPOKEN if (S / 'voice' / (v + '.mp3')).exists()]
print('нет записи:', sorted(set(SPOKEN) - set(VOICE)))
s = s.replace('/*VOICE*/[]', json.dumps(VOICE))

# Один файл: всё внутри. Если голоса больше 8 МБ, он берётся с CDN, нужен интернет
h = s
for f in IMG:
    h = h.replace(f, uri(f))
h = h.replace('/*FX*/{}', json.dumps({k: uri(v) for k, v in FX.items()}))
small = sum((S / 'voice' / (v + '.mp3')).stat().st_size for v in VOICE) < 8e6
h = h.replace('/*VURL*/null', '(n=>(' + json.dumps({v: uri('voice/' + v + '.mp3') for v in VOICE}) + ')[n])' if small else "(n=>'https://cdn.jsdelivr.net/gh/savelyevalexandr82-web/chemodan@main/dist/voice/'+n+'.mp3')")
(D / 'Chemodan.html').write_text(h)

# Тильда
t = s.replace('window.dataLayer = window.dataLayer || []', 'window.dataLayer = parent.dataLayer = parent.dataLayer || []')
assert t != s
for f in IMG:
    t = t.replace(f, '%BASE%' + f)
    shutil.copy(S / f, D / f)
t = t.replace('/*FX*/{}', json.dumps({k: '%BASE%' + v for k, v in FX.items()}))
t = t.replace('/*VURL*/null', "(n=>'%BASE%voice/'+n+'.mp3')")
(D / 'fx').mkdir(exist_ok=True)
for v in FX.values():
    shutil.copy(S / v, D / v)
(D / 'voice').mkdir(exist_ok=True)
for v in VOICE:
    shutil.copy(S / 'voice' / (v + '.mp3'), D / 'voice')
(D / 'chemodan.js').write_text(
    '(()=>{const b=document.currentScript.src.replace(/[^/]*$/,"");'
    'document.getElementById("case64").srcdoc=' + json.dumps(t) + '.split("%BASE%").join(b)})();')
print('голос:', len(VOICE), 'файлов')
