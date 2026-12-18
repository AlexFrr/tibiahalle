# Kontaktbogen von Items (Server-IDs) rendern: python3 catalog.py out.png "suchwort1,suchwort2" oder ids
import sys, re, tibialib as T, numpy as np, pickle, os
from PIL import Image, ImageDraw
U='/mnt/user-data/uploads/'
if not os.path.exists('/tmp/cat_cache.pkl'):
    s2c,fl=T.load_items_otb(U+'forgottenserver-1.2/data/items/items.otb')
    dat=T.load_dat(U+'GAMEOT/otclientv8-master/data/things/1098/Tibia.dat')
    names=pickle.load(open('/home/claude/names.pkl','rb'))
    pickle.dump((s2c,dat,names),open('/tmp/cat_cache.pkl','wb'))
s2c,dat,names=pickle.load(open('/tmp/cat_cache.pkl','rb'))
spr=T.Spr(U+'GAMEOT/otclientv8-master/data/things/1098/Tibia.spr')
def img(sid):
    cid=s2c.get(sid); t=dat['item'].get(cid)
    if not t: return None
    g=t['groups'][0]; w,h=g['w'],g['h']; out=np.zeros((h*32,w*32,4),np.uint8)
    for hy in range(h):
        for wx in range(w):
            idx=((((0*g['pz'])*g['py'])*g['px'])*g['layers']*h+hy)*w+wx
            im=spr.get(g['spr'][idx]); y=(h-1-hy)*32; x=(w-1-wx)*32; m=im[...,3:4]>0
            out[y:y+32,x:x+32]=np.where(m,im,out[y:y+32,x:x+32])
    return Image.fromarray(out)
args=sys.argv[2]
if re.match(r'^[\d,\-]+$',args):
    ids=[]
    for part in args.split(','):
        if '-' in part: a,b=map(int,part.split('-')); ids+=list(range(a,b+1))
        else: ids.append(int(part))
else:
    words=args.split(','); ids=sorted(i for i,n in names.items() if any(w in n.lower() for w in words))
ids=ids[:int(sys.argv[3]) if len(sys.argv)>3 else 120]
cols=12; cw=80; ch=90
sheet=Image.new('RGBA',(cols*cw,((len(ids)+cols-1)//cols)*ch),(60,60,60,255)); d=ImageDraw.Draw(sheet)
for k,i in enumerate(ids):
    im=img(i); x=(k%cols)*cw; y=(k//cols)*ch
    if im:
        if im.width>64: im=im.resize((64,int(im.height*64/im.width)))
        sheet.alpha_composite(im,(x+8,y+max(0,64-im.height)))
    d.text((x+2,y+66),str(i),fill=(255,255,0)); d.text((x+2,y+77),names.get(i,'?')[:13],fill=(200,200,200))
sheet.save(sys.argv[1]); print(len(ids))
