"""Карта дебютов картинкой: python3 tools/map.py → src/map.png (нужен playwright)"""
from pathlib import Path as P
from playwright.sync_api import sync_playwright
import base64
S = P(__file__).resolve().parent.parent / 'src'
js = ''.join('<script>' + (S / (n + '.js')).read_text() + '</script>' for n in ['pieces', 'engine', 'content'])
font = base64.b64encode((S / 'playfair.woff').read_bytes()).decode()
html = '''<!doctype html><meta charset=utf-8><style>@font-face{font-family:P;src:url(data:font/woff;base64,''' + font + ''')}
*{box-sizing:border-box}body{margin:0;width:1080px;padding:54px 48px 44px;background:radial-gradient(#fffaf0,#f3dfb6);font:22px/1.35 Arial;color:#372012}
h1{font:700 62px/1 P;margin:0;text-align:center}h1 em{color:#842338}.sub{text-align:center;color:#7a5a3c;margin:14px 0 30px;font-size:25px}
h2{font:700 31px P;color:#842338;margin:24px 0 12px;border-bottom:2px solid #dfc594;padding-bottom:7px}.g{display:grid;grid-template-columns:repeat(4,1fr);gap:20px}
.g.n3{grid-template-columns:repeat(3,1fr)}.g.n2{grid-template-columns:repeat(2,1fr)}.n2 section{display:grid;grid-template-columns:228px 1fr;gap:18px}
.mini{position:relative;aspect-ratio:1;border-radius:5px;overflow:hidden;background:conic-gradient(#b58863 25%,#f0d9b5 0 50%,#b58863 0 75%,#f0d9b5 0) 0 0/25% 25%}
.mini div{position:absolute;width:12.5%;height:12.5%}.mini svg{display:block;width:100%;height:100%}h3{font:700 24px/1.1 P;margin:11px 0 5px}.n2 h3{margin-top:0}.m{font-size:17.500px;font-weight:700;color:#95602a}.p{font-size:17.500px;margin-top:5px;line-height:1.3}
footer{margin-top:30px;padding-top:18px;border-top:2px solid #dfc594;text-align:center;font-size:23px}</style><h1>Карта дебютов <em>дедушки</em></h1><div class=sub>Выбери по одному для каждого случая и играй только их</div><div id=a></div><footer><b>alexsaveliev.ru/lovushki</b> · 41 ловушка в дебюте</footer>''' + js + '''<script>
const RU={K:'Кр',Q:'Ф',R:'Л',B:'С',N:'К'},T={w:'Играю белыми',e:'Чёрными против 1.e4',d:'Чёрными против 1.d4'};
a.innerHTML=Object.entries(T).map(([k,v])=>{const L=OPENINGS.filter(x=>x.group===k);return '<h2>'+v+'</h2><div class="g n'+L.length+'">'+L.map(x=>{let s=Chess.start(),M=x.steps.map(y=>y.m).join(' ').split(' ');for(const t of M)s=Chess.play(s,Chess.san(s,t));
return '<section><div class=mini>'+s.b.map((p,i)=>{if(!p)return '';const f=i&7,r=i>>3,w=x.side==='w';return `<div style="left:${(w?f:7-f)*12.5}%;top:${(w?7-r:r)*12.5}%">${pieces[p]}</div>`}).join('')+'</div><div><h3>'+x.name+'</h3><div class=m>'+M.map((t,i)=>(i%2?'':(i/2+1)+'.')+t.replace(/O/g,'0').replace(/[KQRBN]/g,c=>RU[c])).join(' ')+'</div><div class=p>'+(L.length<3?x.plan:[x.plan[0]]).join('<br>')+'</div></div></section>'}).join('')+'</div>'}).join('')</script>'''
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1080, 'height': 800}); pg.set_content(html); pg.wait_for_timeout(400)
    pg.screenshot(path=str(S / 'map.png'), full_page=True); b.close()
from PIL import Image
Image.open(S / 'map.png').convert('RGB').quantize(200, dither=0).save(S / 'map.png')
