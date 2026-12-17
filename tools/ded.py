"""Дедушка без фона: python3 tools/ded.py папка_с_mp4 папка_результата
Все клипы приведены к одному размеру и положению головы, чтобы смена кадра не дёргалась."""
import subprocess,json,os,sys
import numpy as np, cv2
from PIL import Image
D=sys.argv[1].rstrip('/')+'/';O=sys.argv[2].rstrip('/')+'/'
cuts=json.load(open(D+'cuts.json'));W,H=480,854;SW,SH=240,252;TW=92.  # ширина тюрбана в кадре
L=[('p01-vo','vo'),('p02-pochemu','pochemu'),('p03-ne-oshibaysya','palec'),('p04-oy-oy','oy'),('p05-krasivo','krasivo'),('p07-ya-zhe-govoril','govoril'),('p08-smotri-syuda','smotri'),('p09-podozritelno','hm'),('p10-priehali','priehali'),('p11-popalsya','ha'),('p12-tss-lovushka','tss')]
def frames(p,s,l,fps=20):
    raw=subprocess.run(['ffmpeg','-v','error','-ss',str(s),'-t',str(l),'-i',D+p+'_t1.mp4','-vf',f'fps={fps}','-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True,check=True).stdout
    a=np.frombuffer(raw,np.uint8).reshape(-1,H,W,3).astype(np.float32)
    bg=(a[:,:60,:,1]-np.maximum(a[:,:60,:,0],a[:,:60,:,2])).min();out=[]
    for f in a:
        m=np.maximum(f[...,0],f[...,2]);al=1-np.clip((f[...,1]-m-6)/(bg*.5-6),0,1)
        g=f.copy();g[...,1]=np.minimum(g[...,1],m);out.append(np.dstack([g*al[...,None],al*255]))
    return out
def head(f):
    al=f[...,3]>200;rows=np.where(al.sum(1)>6)[0];top=rows[0];w=0
    for y in range(top+20,top+85):
        x=np.where(al[y])[0]
        if len(x) and x[-1]-x[0]>w: w=x[-1]-x[0];c=(x[-1]+x[0])/2
    return top,w,c
def put(f,t,w,c):
    k=TW/w;M=np.float32([[k,0,SW/2-c*k],[0,k,8-t*k]])
    q=cv2.warpAffine(f,M,(SW,SH),flags=cv2.INTER_AREA);a=q[...,3:]
    return Image.fromarray(np.clip(np.dstack([np.where(a>1,q[...,:3]*255/np.maximum(a,1),0),a]),0,255).astype(np.uint8),'RGBA')
def save(n,fr,loop):
    fr[0].save(O+n+'.webp',save_all=True,append_images=fr[1:],duration=50,loop=loop,quality=58,alpha_quality=70,method=4);print(n,len(fr),os.path.getsize(O+n+'.webp'))
for p,n in L:
    c=cuts[p+'_t1'];F=frames(p,c['from'],max(c['len']+.7,2.2));h=np.median([head(f) for f in F],0)
    save(n,[put(f,*h) for f in F],1)
F=frames('p07-ya-zhe-govoril',3.2,.3);put(F[0],*head(F[0])).save(O+'idle.webp',quality=86)
F=frames('p07-ya-zhe-govoril',1.0,1.3);h=np.median([head(f) for f in F],0);P=[put(f,*h) for f in F];save('talk',P+P[-2:0:-1],0)
# Крупные кадры для карточки характера
SW,SH,TW=520,560,196.
for p,n,t in [('p11-popalsya','ha',1.2),('p05-krasivo','krasivo',3.4),('p03-ne-oshibaysya','palec',1.2),('p04-oy-oy','oy',1.2),('p09-podozritelno','hm',1.2)]:
    f=frames(p,t,.12)[0];put(f,*head(f)).save(O+'kart-'+n+'.webp',quality=86)
