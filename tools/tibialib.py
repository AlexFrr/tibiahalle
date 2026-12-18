import struct, re
import numpy as np

def otb_nodes(data, start):
    """Generic OTB/OTBM node parser. yields tree as (type, props bytes, children list)."""
    pat = re.compile(rb'[\xfd\xfe\xff]')
    stack = []; root = None; i = start
    assert data[i] == 0xFE
    while True:
        m = pat.search(data, i)
        j = m.start(); c = data[j]
        if stack and not stack[-1][3]: stack[-1][1].extend(data[i:j])
        if c == 0xFD:
            if stack and not stack[-1][3]: stack[-1][1].append(data[j+1])
            i = j+2; continue
        if c == 0xFE:
            if stack: stack[-1][3] = True
            n = [data[j+1], bytearray(), [], False]
            if stack: stack[-1][2].append(n)
            stack.append(n); i = j+2; continue
        n = stack.pop(); n[3] = True; i = j+1
        if not stack: return n

def load_items_otb(path):
    data = open(path,'rb').read()
    root = otb_nodes(data, 4)
    s2c = {}; flags = {}
    for n in root[2]:
        p = bytes(n[1]); f = struct.unpack_from('<I', p, 0)[0]; k = 4; sid = cid = None
        while k < len(p):
            a = p[k]; ln = struct.unpack_from('<H', p, k+1)[0]; v = p[k+3:k+3+ln]; k += 3+ln
            if a == 0x10: sid = struct.unpack_from('<H', v)[0]
            elif a == 0x11: cid = struct.unpack_from('<H', v)[0]
        if sid is not None: s2c[sid] = cid; flags[sid] = (n[0], f)
    return s2c, flags

ATTR_NAMES = {0:'ground',1:'groundBorder',2:'onBottom',3:'onTop',4:'container',5:'stackable',6:'forceUse',7:'multiUse',8:'writable',9:'writableOnce',10:'fluidContainer',11:'splash',12:'notWalkable',13:'notMoveable',14:'blockProjectile',15:'notPathable',16:'noMoveAnimation',17:'pickupable',18:'hangable',19:'hookSouth',20:'hookEast',21:'rotateable',22:'light',23:'dontHide',24:'translucent',25:'displacement',26:'elevation',27:'lyingCorpse',28:'animateAlways',29:'minimapColor',30:'lensHelp',31:'fullGround',32:'look',33:'cloth',34:'market',35:'defaultAction',36:'wrapable',37:'unwrapable',38:'topEffect',254:'usable'}

def load_dat(path):
    d = open(path,'rb').read()
    sig, ni, no, ne, nm = struct.unpack_from('<IHHHH', d, 0); o = 12
    cats = {'item': {}, 'outfit': {}, 'effect': {}, 'missile': {}}
    def u8():
        nonlocal o; v = d[o]; o += 1; return v
    def u16():
        nonlocal o; v = struct.unpack_from('<H', d, o)[0]; o += 2; return v
    def u32():
        nonlocal o; v = struct.unpack_from('<I', d, o)[0]; o += 4; return v
    for cat, first, last in (('item',100,ni),('outfit',1,no),('effect',1,ne),('missile',1,nm)):
        for tid in range(first, last+1):
            t = {'attrs': {}}
            while True:
                a = u8()
                if a == 0xFF: break
                nm_ = ATTR_NAMES.get(a)
                if nm_ is None: raise ValueError(f'unknown attr {a} at {cat} {tid} off {o}')
                if a in (0,8,9,26,29,30,33,35): t['attrs'][nm_] = u16()
                elif a in (22,25): t['attrs'][nm_] = (u16(), u16())
                elif a == 34:
                    u16(); u16(); u16(); ln = u16(); name = d[o:o+ln].decode('latin1'); o += ln; u16(); u16()
                    t['attrs']['marketName'] = name
                else: t['attrs'][nm_] = True
            groups = []
            ng = u8() if cat == 'outfit' else 1
            for g in range(ng):
                gt = u8() if cat == 'outfit' else 0
                w = u8(); h = u8()
                if w > 1 or h > 1: u8()
                layers = u8(); px = u8(); py = u8(); pz = u8(); fr = u8()
                if fr > 1:
                    u8(); u32(); u8()
                    durs = [(u32(), u32()) for _ in range(fr)]
                else: durs = [(0,0)]
                n = w*h*layers*px*py*pz*fr
                spr = list(struct.unpack_from('<%dI' % n, d, o)); o += 4*n
                groups.append(dict(type=gt, w=w, h=h, layers=layers, px=px, py=py, pz=pz, frames=fr, durs=[a for a,b in durs], spr=spr))
            t['groups'] = groups
            cats[cat][tid] = t
    assert o == len(d), (o, len(d))
    return cats

class Spr:
    def __init__(self, path):
        self.d = open(path,'rb').read()
        self.count = struct.unpack_from('<I', self.d, 4)[0]
    def get(self, sid):
        img = np.zeros((32,32,4), np.uint8)
        if sid == 0 or sid > self.count: return img
        off = struct.unpack_from('<I', self.d, 8 + (sid-1)*4)[0]
        if off == 0: return img
        d = self.d; o = off + 3; size = struct.unpack_from('<H', d, o)[0]; o += 2; end = o + size
        flat = img.reshape(-1,4); px = 0
        while o < end:
            tr, col = struct.unpack_from('<HH', d, o); o += 4; px += tr
            rgb = np.frombuffer(d, np.uint8, col*3, o).reshape(-1,3); o += col*3
            flat[px:px+col,:3] = rgb; flat[px:px+col,3] = 255; px += col
        return img

def load_otbm_region(path, x0, y0, x1, y1, zs):
    data = open(path,'rb').read()
    pat = re.compile(rb'[\xfd\xfe\xff]')
    tiles = {}; stack = []; area = None; i = 4; cur = None
    def done(n):
        nonlocal area, cur
        t, p = n[0], bytes(n[1])
        if t == 4: area = struct.unpack_from('<HHB', p, 0)
        elif t in (5, 14):
            x = area[0]+p[0]; y = area[1]+p[1]; z = area[2]; k = 2; house = 0
            if t == 14: house = struct.unpack_from('<I', p, 2)[0]; k = 6
            if not (x0 <= x <= x1 and y0 <= y <= y1 and z in zs): cur = None; return
            cur = {'items': [], 'house': house, 'flags': 0}; tiles[(x,y,z)] = cur
            while k < len(p):
                a = p[k]; k += 1
                if a == 3: cur['flags'] = struct.unpack_from('<I', p, k)[0]; k += 4
                elif a == 9: cur['items'].append({'id': struct.unpack_from('<H', p, k)[0]}); k += 2
                else: break
        elif t == 6 and cur is not None and len(stack) >= 1:
            # only direct children of tile (stack[-1] is tile when depth matches)
            parent = stack[-1] if stack else None
            if parent is not None and parent[0] in (5,14):
                it = {'id': struct.unpack_from('<H', p, 0)[0]}; k = 2
                while k < len(p):
                    a = p[k]; k += 1
                    if a == 4: it['aid'] = struct.unpack_from('<H', p, k)[0]; k += 2
                    elif a == 5: it['uid'] = struct.unpack_from('<H', p, k)[0]; k += 2
                    elif a == 15: it['count'] = p[k]; k += 1
                    elif a == 6:
                        ln = struct.unpack_from('<H', p, k)[0]; it['text'] = p[k+2:k+2+ln].decode('latin1'); k += 2+ln
                    elif a == 8:
                        it['dest'] = struct.unpack_from('<HHB', p, k); k += 5
                    else: break
                cur['items'].append(it)
    while True:
        m = pat.search(data, i)
        if not m: break
        j = m.start(); c = data[j]
        if stack and not stack[-1][2]: stack[-1][1].extend(data[i:j])
        if c == 0xFD:
            if stack and not stack[-1][2]: stack[-1][1].append(data[j+1])
            i = j+2; continue
        if c == 0xFE:
            if stack and not stack[-1][2]:
                stack[-1][2] = True; n = stack[-1]; stack.pop(); done(n); stack.append(n)
            stack.append([data[j+1], bytearray(), False]); i = j+2; continue
        n = stack.pop()
        if not n[2]: done(n)
        i = j+1
        if not stack: break
    return tiles
