"""Сборка: python3 build.py
dist/Chemodan.html — всё в одном файле, открывается без интернета.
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
for n in ['pieces', 'cg', 'engine', 'content', 'app', 'duel']:
    t = '<script src="' + n + '.js"></script>'
    assert t in s, n
    s = s.replace(t, '<script>' + (S / (n + '.js')).read_text() + '</script>')

IMG = ['case.webp', 'lid.webp', 'idle.webp', 'map.png']
FX = ['tss', 'ha', 'oy', 'krasivo', 'smotri']

# Один файл
h = s
for f in IMG:
    h = h.replace(f, uri(f))
h = h.replace("FX[n] + '.webp'", "FX[n].webp").replace("FX[n] + '.mp3'", "FX[n].mp3")
for n in FX:
    h = h.replace("'fx/" + n + "'", json.dumps({e: uri('fx/' + n + '.' + e) for e in ('webp', 'mp3')}))
(D / 'Chemodan.html').write_text(h)

# Тильда
t = s.replace('window.dataLayer = window.dataLayer || []', 'window.dataLayer = parent.dataLayer = parent.dataLayer || []')
assert t != s
for f in IMG:
    t = t.replace(f, '%BASE%' + f)
    shutil.copy(S / f, D / f)
t = t.replace("'fx/", "'%BASE%fx/")
shutil.copytree(S / 'fx', D / 'fx', dirs_exist_ok=True)
(D / 'chemodan.js').write_text(
    '(()=>{const b=document.currentScript.src.replace(/[^/]*$/,"");'
    'document.getElementById("case64").srcdoc=' + json.dumps(t) + '.split("%BASE%").join(b)})();')
