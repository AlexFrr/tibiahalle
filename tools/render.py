import tibialib as T, numpy as np, sys, pickle
from PIL import Image
U='/mnt/user-data/uploads/'
s2c,fl=T.load_items_otb(U+'forgottenserver-1.2/data/items/items.otb')
dat=T.load_dat(U+'GAMEOT/otclientv8-master/data/things/1098/Tibia.dat')
spr=T.Spr(U+'GAMEOT/otclientv8-master/data/things/1098/Tibia.spr')
def thing_img(cid, x, y, z, cnt=1):
    t = dat['item'].get(cid)
    if not t: return None, t
    g = t['groups'][0]; w,h = g['w'], g['h']
    px, py, pz = x % g['px'], y % g['py'], z % g['pz']
    if t['attrs'].get('stackable') and g['px']*g['py']==8:
        c = cnt; i = 0 if c<=1 else 1 if c==2 else 2 if c==3 else 3 if c==4 else 4 if c<10 else 5 if c<25 else 6 if c<50 else 7
        px, py = i % 4, i // 4
    out = np.zeros((h*32, w*32, 4), np.uint8)
    for L in range(g['layers'] if g['layers']==1 else 1):
        for hy in range(h):
            for wx in range(w):
                idx = (((((0*g['pz'] + pz)*g['py'] + py)*g['px'] + px)*g['layers'] + L)*h + hy)*w + wx
                im = spr.get(g['spr'][idx])
                yy = (h-1-hy)*32; xx = (w-1-wx)*32
                m = im[...,3:4] > 0
                out[yy:yy+32, xx:xx+32] = np.where(m, im, out[yy:yy+32, xx:xx+32])
    return out, t
def blit(canvas, img, bx, by):
    h, w = img.shape[:2]; x0 = bx - w + 32; y0 = by - h + 32
    H, W = canvas.shape[:2]
    sx0 = max(0,-x0); sy0 = max(0,-y0); x0c = max(0,x0); y0c = max(0,y0)
    x1 = min(W, x0+w); y1 = min(H, y0+h)
    if x1<=x0c or y1<=y0c: return
    src = img[sy0:sy0+(y1-y0c), sx0:sx0+(x1-x0c)]; dst = canvas[y0c:y1, x0c:x1]
    m = src[...,3:4] > 0; dst[:] = np.where(m, src, dst)
def render(tiles, x0, y0, x1, y1, z):
    W = (x1-x0+1)*32; H = (y1-y0+1)*32
    c = np.zeros((H, W, 4), np.uint8); c[...,3]=255
    for y in range(y0, y1+1):
        for x in range(x0, x1+1):
            tl = tiles.get((x,y,z))
            if not tl: continue
            # order: ground, onBottom, normal (in order), onTop
            ents = []
            for it in tl['items']:
                cid = s2c.get(it['id']); 
                if cid is None: continue
                t = dat['item'].get(cid)
                if not t: continue
                a = t['attrs']
                pr = 0 if 'ground' in a else 1 if ('groundBorder' in a) else 2 if 'onBottom' in a else 4 if 'onTop' in a else 3
                ents.append((pr, cid, it))
            ents.sort(key=lambda e: e[0])
            elev = 0
            for pr, cid, it in ents:
                img, t = thing_img(cid, x, y, z, it.get('count',1))
                if img is None: continue
                d = t['attrs'].get('displacement', (0,0))
                blit(c, img, (x-x0)*32 - elev - d[0], (y-y0)*32 - elev - d[1])
                elev = min(24, elev + t['attrs'].get('elevation', 0))
    return c
if __name__ == "__main__" and False:
    x0,y0,x1,y1,z = map(int, sys.argv[1:6]); out = sys.argv[6]
    tiles = T.load_otbm_region(U+'forgottenserver-1.2/data/world/forgotten.otbm', x0-2, y0-2, x1+2, y1+2, {z})
    pickle.dump(tiles, open(out+'.pkl','wb'))
    img = render(tiles, x0, y0, x1, y1, z)
    im = Image.fromarray(img); im.save(out)
    print(len(tiles), im.size)
