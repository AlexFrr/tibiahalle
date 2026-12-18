# Baut die Arcade-Map (Server-IDs) und exportiert map.json + layout.json (Client-IDs)
import pickle, re, json, random, sys
import tibialib as T

random.seed(7)
U = '/mnt/user-data/uploads/'
OUT = '/home/claude/tibiahalle/app/assets/'
s2c, dat, names = pickle.load(open('/tmp/cat_cache.pkl', 'rb'))
OLD = pickle.load(open('/home/claude/area2.png.pkl', 'rb'))  # alte OT-Map (Server-IDs)
WALLX = open('/tmp/rme/data/1098/walls.xml').read()

X0, Y0, W, H = 1000, 1000, 100, 74
M = {}  # (x,y) -> [server ids...]  (erstes = Boden)
EXTRA = {}  # (x,y,index) -> dict(text=..)

def attr(sid):
    t = dat['item'].get(s2c.get(sid)); return t['attrs'] if t else {}
def ground(x, y, sid):
    t = M.setdefault((x, y), []);
    if t and attr(t[0]).get('ground'): t[0] = sid
    else: t.insert(0, sid)
MOVABLE_OK = set(range(2626, 2638)) | {10017}
def add(x, y, sid, text=None):
    t = M.setdefault((x, y), []); t.append(sid)
    e = {}
    if text: e['text'] = text
    if sid not in MOVABLE_OK and not attr(sid).get('notMoveable'): e['fix'] = 1
    if e: EXTRA[(x, y, len(t) - 1)] = e
def clear_items(x, y):
    t = M.get((x, y));
    if t: M[(x, y)] = [i for i in t if attr(i).get('ground')][:1]
def fill(x0, y0, x1, y1, sid):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1): ground(x, y, sid() if callable(sid) else sid)

# ---------------- Wände (RME-Pinsel) ----------------
def wall_brush(name):
    m = re.search(r'<brush name="%s" type="wall"[^>]*>(.*?)</brush>' % re.escape(name), WALLX, re.S).group(1)
    b = {}
    for wt in re.finditer(r'<wall type="([^"]+)">(.*?)</wall>', m, re.S):
        items = [int(i) for i, c in re.findall(r'<item id="(\d+)" chance="(\d+)"', wt.group(2)) if c != '0']
        doors = {(t, o): int(i) for i, t, o in re.findall(r'<door id="(\d+)" type="([^"]+)" open="(\w+)"', wt.group(2))}
        win = re.findall(r'<door id="(\d+)" type="window"', wt.group(2))
        b[wt.group(1)] = {'items': items, 'doors': doors, 'window': int(win[0]) if win else None}
    return b
WALLS = {}  # (x,y) -> brush name
def wall_rect(x0, y0, x1, y1, brush):
    for x in range(x0, x1 + 1): WALLS[(x, y0)] = brush; WALLS[(x, y1)] = brush
    for y in range(y0, y1 + 1): WALLS[(x0, y)] = brush; WALLS[(x1, y)] = brush
def wall_line(x0, y0, x1, y1, brush):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1): WALLS[(x, y)] = brush
DOORS = {}  # (x,y) -> 'door'|'window'|'gap'
def place_walls():
    cache = {}
    for (x, y), bn in WALLS.items():
        if DOORS.get((x, y)) == 'gap': continue
        b = cache.setdefault(bn, wall_brush(bn))
        N, S, E, Wn = (x, y - 1) in WALLS, (x, y + 1) in WALLS, (x + 1, y) in WALLS, (x - 1, y) in WALLS
        top, left = E, S
        if top and left: kind = 'corner'
        elif top: kind = 'horizontal'
        elif left: kind = 'vertical'
        elif Wn and N: kind = 'pole'
        elif Wn: kind = 'horizontal'
        elif N: kind = 'vertical'
        else: kind = 'pole'
        d = DOORS.get((x, y))
        if d == 'door' and kind in ('horizontal', 'vertical'): sid = b[kind]['doors'].get(('normal', 'true'))
        elif d == 'window' and kind in ('horizontal', 'vertical') and b[kind]['window']: sid = b[kind]['window']
        else: sid = b[kind]['items'][0]
        add(x, y, sid)
    return

# ---------------- Bodenränder (RME, vereinfacht für Gras) ----------------
GRASS = [4526] * 40 + [4527, 4528, 4529, 4530, 4531, 4532, 4533, 4535, 4536, 4537]
GRASS_SET = set(range(4526, 4542)) | {106}
GB = {'n': 4542, 'e': 4543, 's': 4544, 'w': 4545, 'cnw': 4546, 'cne': 4547, 'csw': 4548, 'cse': 4549, 'dnw': 4550, 'dne': 4551, 'dsw': 4552, 'dse': 4553}
def is_grass(x, y):
    t = M.get((x, y)); return bool(t) and t[0] in GRASS_SET
def borders():
    for (x, y), t in list(M.items()):
        if not t or t[0] in GRASS_SET or not attr(t[0]).get('ground'): continue
        if (x, y) in WALLS: continue
        if t[0] not in BORDERABLE: continue
        n, s, e, w = is_grass(x, y - 1), is_grass(x, y + 1), is_grass(x + 1, y), is_grass(x - 1, y)
        nw, ne, sw, se = is_grass(x - 1, y - 1), is_grass(x + 1, y - 1), is_grass(x - 1, y + 1), is_grass(x + 1, y + 1)
        pieces = []
        if n and w: pieces.append('dnw')
        if n and e: pieces.append('dne')
        if s and w: pieces.append('dsw')
        if s and e: pieces.append('dse')
        if n and not (w or e): pieces.append('n')
        elif n and not ('dnw' in pieces and 'dne' in pieces): pass
        if s and not (w or e): pieces.append('s')
        if e and not (n or s): pieces.append('e')
        if w and not (n or s): pieces.append('w')
        if nw and not n and not w: pieces.append('cnw')
        if ne and not n and not e: pieces.append('cne')
        if sw and not s and not w: pieces.append('csw')
        if se and not s and not e: pieces.append('cse')
        for p in pieces:
            t.insert(1, GB[p])
            for k in sorted([k for k in EXTRA if k[0] == x and k[1] == y], key=lambda k: -k[2]): EXTRA[(x, y, k[2] + 1)] = EXTRA.pop(k)
BORDERABLE = {724, 791, 406, 9067, 103, 280}

# ---------------- Stempel aus der alten Map ----------------
NATURE = re.compile(r'grass|flower|tree|bush|fern|road|dirt|earth|pavement|stone tile|railing|wall|torch|sign|blackboard|statue|lamp|pillar|banner|shield|tapestry|bars|coal basin|chair|fittings')
def stamp(sx0, sy0, sx1, sy1, dx0, dy0, floor, keep=lambda sid, n: True, keep_ground=lambda sid: False):
    for sy in range(sy0, sy1 + 1):
        for sx in range(sx0, sx1 + 1):
            t = OLD.get((sx, sy, 7)); x, y = dx0 + sx - sx0, dy0 + sy - sy0
            if not t: continue
            items = [i['id'] for i in t['items']]
            g = items[0] if items and attr(items[0]).get('ground') else None
            ground(x, y, g if g and keep_ground(g) else floor)
            for k, it in enumerate(t['items'][1 if g else 0:]):
                sid = it['id']; n = names.get(sid, '')
                if keep(sid, n): add(x, y, sid, it.get('text'))
    return (dx0 - sx0, dy0 - sy0)

# =====================================================================
#                              LAYOUT
# =====================================================================
L = {'origin': [X0, Y0]}
P = lambda x, y: (X0 + x, Y0 + y)
fill(X0, Y0, X0 + W - 1, Y0 + H - 1, lambda: random.choice(GRASS))

# ---- Hauptgebäude ----
BX0, BY0, BX1, BY1 = X0 + 6, Y0 + 4, X0 + 74, Y0 + 46
fill(BX0, BY0, BX1, BY1, 406)  # weißer Marmor
wall_rect(BX0, BY0, BX1, BY1, 'marble wall')
HALL_W, HALL_E = X0 + 34, X0 + 46
wall_line(HALL_W, BY0, HALL_W, BY1, 'marble wall'); wall_line(HALL_E, BY0, HALL_E, BY1, 'marble wall')
MIDY = Y0 + 25
wall_line(BX0, MIDY, HALL_W, MIDY, 'marble wall'); wall_line(HALL_E, MIDY, BX1, MIDY, 'marble wall')
# Türen
ENT = (X0 + 40, BY1)
DOORS[(ENT[0], ENT[1])] = 'door'
for yy in (Y0 + 15, Y0 + 35):
    for xx in (HALL_W, HALL_E): DOORS[(xx, yy)] = 'door'
# Fenster rundum
for x in range(BX0 + 3, BX1 - 1, 4):
    if abs(x - ENT[0]) > 3 and x not in (HALL_W, HALL_E): DOORS[(x, BY0)] = 'window'; DOORS[(x, BY1)] = 'window'
for y in list(range(BY0 + 3, MIDY - 1, 4)) + list(range(MIDY + 3, BY1 - 1, 4)): DOORS[(BX0, y)] = 'window'; DOORS[(BX1, y)] = 'window'

# ---- Halle (Mitte): roter Teppich, Säulen, Statuen ----
def carpet(x0, y0, x1, y1, ids):  # 9er-Set: nw n ne w c e sw s se
    nw, n, ne, w, c, e, sw, s, se = ids
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            k = (0 if y == y0 else 2 if y == y1 else 1) * 3 + (0 if x == x0 else 2 if x == x1 else 1)
            add(x, y, [nw, n, ne, w, c, e, sw, s, se][k])
RED = list(range(1794, 1803))
carpet(X0 + 38, Y0 + 6, X0 + 42, BY1 - 1, RED)
for y in range(Y0 + 8, BY1 - 2, 6):
    add(X0 + 36, y, 1515); add(X0 + 44, y, 1515)  # Marmorsäulen
add(X0 + 37, Y0 + 6, 1448); add(X0 + 43, Y0 + 6, 1448)  # Engelstatuen
add(X0 + 40, Y0 + 5, 1444, 'Tibia Arcade – have fun!')  # Heldenstatue
for y in range(Y0 + 9, BY1, 6): add(HALL_W + 1, y, 2104); add(HALL_E - 1, y, 2106)

# ---- Raum Ludo (oben links) ----
R_LUDO = (BX0 + 1, BY0 + 1, HALL_W - 1, MIDY - 1)
fill(*R_LUDO, 9067)
LUDO_SRC = (33066, 32847, 33078, 32858)
lx, ly = X0 + 14, Y0 + 9
d = stamp(*LUDO_SRC, lx, ly, 9067, keep=lambda sid, n: not re.search(r'railing|stone floor|coconut|blood herb|talon|metal fittings|crystal pedestal', n) and sid not in (26378, 26379, 26380, 26381), keep_ground=lambda g: g in (406, 3169, 9067))
L['ludo'] = {'d': d}
# Deko wie auf dem alten Screenshot
SL = lambda sx, sy: (sx - 33066 + lx, sy - 32847 + ly)
for cells in ([(33069, 32853), (33070, 32853), (33071, 32853)], [(33072, 32850), (33072, 32851), (33072, 32852)], [(33073, 32853), (33074, 32853), (33075, 32853)], [(33072, 32854), (33072, 32855), (33072, 32856)]):
    for c in cells: add(*SL(*c), 6280)  # Partykuchen auf den Zielfeldern
for c in [(33069, 32850), (33075, 32850), (33075, 32856), (33069, 32856)]: add(*SL(*c), random.choice([2112, 11255, 5080]))  # Teddys auf den freien Eckfeldern
for (x, y, b) in [(lx - 1, ly + 4, 6575), (lx - 1, ly + 9, 6577), (lx + 13, ly + 1, 6577), (lx + 13, ly + 8, 6575), (lx + 5, ly - 1, 6575), (lx + 8, ly + 12, 6577), (lx - 1, ly + 1, 8705), (lx + 3, ly + 12, 8706)]: add(x, y, b)
# Holzrahmen (Geländer) wie im alten Ludo-Raum, Eingang rechts
FX0, FY0, FX1, FY1 = lx - 3, ly - 2, lx + 15, ly + 13
for x in range(FX0, FX1 + 1):
    for y in (FY0, FY1):
        if (x, y) in ((FX0, FY0),): add(x, y, 5521)
        elif (x, y) == (FX1, FY1): add(x, y, 5317)
        else: add(x, y, 5315)
for y in range(FY0 + 1, FY1):
    for x in (FX0, FX1):
        if x == FX1 and abs(y - (ly + 5)) <= 1: continue
        add(x, y, 5316)
for (x, y) in [(lx - 2, ly + 1), (lx + 14, ly + 10), (lx + 12, ly - 1), (lx, ly + 12)]: add(x, y, 7172)
for (x, y) in [(lx - 2, ly - 1), (lx - 2, ly + 12), (lx + 14, ly - 1), (lx + 14, ly + 12), (lx - 2, ly + 6)]:
    for sid in random.sample([6506, 6510, 6511, 1990, 2331, 8110], 3): add(x, y, sid)
for (x, y, s_) in [(R_LUDO[0] + 1, R_LUDO[1] + 1, 6576), (R_LUDO[2] - 1, R_LUDO[1] + 1, 6576), (R_LUDO[0] + 1, R_LUDO[3] - 1, 6578), (R_LUDO[2] - 1, R_LUDO[3] - 1, 6572)]: add(x, y, s_)
for (x, y) in [(R_LUDO[0] + 2, R_LUDO[1] + 1), (R_LUDO[2] - 2, R_LUDO[3] - 1)]: add(x, y, 8706)
L['ludo']['room'] = R_LUDO

# ---- Raum Bretter: Schach + Reversi (unten links) ----
R_BOARD = (BX0 + 1, MIDY + 1, HALL_W - 1, BY1 - 1)
fill(*R_BOARD, 406)
for y in range(R_BOARD[1], R_BOARD[3] + 1):  # dezentes Schachbrettmuster aus Marmor
    for x in range(R_BOARD[0], R_BOARD[2] + 1):
        if (x + y) % 2: ground(x, y, 407)
BOARD_KEEP = lambda sid, n: not NATURE.search(n) or 'castle' in n or 'pawn' in n or 'token' in n
L['schach'] = {'d': stamp(33093, 32840, 33102, 32849, X0 + 9, MIDY + 6, 406, keep=lambda sid, n: (not NATURE.search(n)) or n.endswith(('pawn', 'castle', 'knight', 'bishop', 'queen', 'king')), keep_ground=lambda g: g in (458, 9224, 10405, 10406, 10407, 10408, 10413, 10414, 10415, 10416))}
L['reversi'] = {'d': stamp(33115, 32841, 33124, 32850, X0 + 22, MIDY + 6, 406, keep=lambda sid, n: sid in (5771, 5773), keep_ground=lambda g: g in GRASS_SET or g in (10405, 10406, 10407, 10408, 10413, 10414, 10415, 10416))}
L['boards_room'] = R_BOARD

# ---- Raum Mühle + Vier gewinnt + Tic-Tac-Toe (oben rechts) ----
R_LOGIC = (HALL_E + 1, BY0 + 1, BX1 - 1, MIDY - 1)
fill(*R_LOGIC, 9224)
L['muehle'] = {'d': stamp(33103, 32842, 33111, 32850, HALL_E + 3, Y0 + 7, 9224, keep=lambda sid, n: 'mill' in n or sid in (1650, 1651, 1652, 1653, 1619, 1717), keep_ground=lambda g: g in (10405, 10406, 10407, 10408, 10413, 10414, 10415, 10416) or 967 <= g <= 1015)}
c4x, c4y = HALL_E + 14, Y0 + 6
L['c4'] = {'d': stamp(33104, 32856, 33113, 32868, c4x, c4y, 410, keep=lambda sid, n: False, keep_ground=lambda g: g in (410,) or 1016 <= g <= 1024 or g in (1261, 1262, 1263, 1264, 1265, 1266, 1267, 1268, 1269))}
L['ttt'] = {'d': L['c4']['d']}
L['logic_room'] = R_LOGIC

# ---- Lounge mit Uno-Tisch (unten rechts) ----
R_LOUNGE = (HALL_E + 1, MIDY + 1, BX1 - 1, BY1 - 1)
fill(*R_LOUNGE, 9067)
ux, uy = HALL_E + 11, MIDY + 8  # Tischplatte 4x3
for y in range(uy, uy + 3):
    for x in range(ux, ux + 4): add(x, y, 1614)
for x in range(ux, ux + 4): add(x, uy - 1, 1666); add(x, uy + 3, 1668)
add(ux - 1, uy + 1, 1669); add(ux + 4, uy + 1, 1667)
L['uno'] = {'table': [ux, uy, ux + 3, uy + 2], 'spawn': [ux + 1, uy + 4]}
def card_table(key, x0, y0, felt):
    for y in range(y0, y0 + 3):
        for x in range(x0, x0 + 4): add(x, y, 1614)
    for x in range(x0, x0 + 4): add(x, y0 - 1, 1666); add(x, y0 + 3, 1668)
    add(x0 - 1, y0 + 1, 1669); add(x0 + 4, y0 + 1, 1667)
    carpet(x0 - 2, y0 - 2, x0 + 5, y0 + 4, felt)
    L[key] = {'table': [x0, y0, x0 + 3, y0 + 2], 'spawn': [x0 + 1, y0 + 4]}
GREEN = list(range(5578, 5587)); BROWN = list(range(5587, 5596))
card_table('maumau', R_LOUNGE[0] + 3, R_LOUNGE[1] + 3, GREEN)
card_table('schwimmen', R_LOUNGE[2] - 7, R_LOUNGE[1] + 3, GREEN)
card_table('blackjack', R_LOUNGE[2] - 7, R_LOUNGE[1] + 11, BROWN)
# Bar + Sofas
for x in range(R_LOUNGE[2] - 6, R_LOUNGE[2] + 1): add(x, R_LOUNGE[3] - 2, 1617)
for x in range(R_LOUNGE[0] + 1, R_LOUNGE[0] + 4): add(x, R_LOUNGE[3] - 1, 1702)
add(R_LOUNGE[0] + 1, R_LOUNGE[1] + 1, 4014); add(R_LOUNGE[2] - 1, R_LOUNGE[1] + 1, 4014)
carpet(ux - 3, uy - 3, ux + 6, uy + 5, list(range(5569, 5578)))

# ---- Außenbereich: Platz, Weg, Brunnen, Bäume ----
for y in range(BY1 + 1, Y0 + H - 2):
    for x in range(ENT[0] - 2, ENT[0] + 3): ground(x, y, 724)
plaza = (ENT[0] - 7, Y0 + 52, ENT[0] + 7, Y0 + 62)
fill(*plaza, 724)
fx, fy = ENT[0], Y0 + 57
add(fx, fy, 1360); add(fx + 1, fy, 1361); add(fx, fy + 1, 1362); add(fx + 1, fy + 1, 1363)
for (x, y) in [(plaza[0], plaza[1]), (plaza[2], plaza[1]), (plaza[0], plaza[3]), (plaza[2], plaza[3]), (ENT[0] - 3, BY1 + 2), (ENT[0] + 3, BY1 + 2)]: add(x, y, 1479)
for x in (plaza[0] + 2, plaza[2] - 2): add(x, plaza[1] + 5, 1662)
add(ENT[0] - 3, Y0 + H - 5, 1438, 'Tibia Arcade\n^ Games inside\n> Football')
L['spawn'] = [ENT[0], Y0 + 64]
# Fußballplatz (rechts draußen) aus dem alten Stadion
fbx, fby = X0 + 80, Y0 + 12
fill(fbx - 2, fby - 2, fbx + 12, fby + 22, 724)
L['fussball'] = {'d': stamp(33084, 32816, 33094, 32834, fbx, fby, 280, keep=lambda sid, n: sid in (1387, 1546, 1547, 1548, 10017), keep_ground=lambda g: g == 280 or g in GRASS_SET or 9043 <= g <= 9057 or 4542 <= g <= 4553)}
for y in range(fby, fby + 19, 2): add(fbx - 2, y, 1651); add(fbx + 12, y, 1653)
for x in range(ENT[0] + 3, fbx - 1): ground(x, Y0 + 50, 724); ground(x, Y0 + 51, 724)
for y in range(fby + 19, Y0 + 52): ground(fbx + 4, y, 724); ground(fbx + 5, y, 724); ground(fbx + 6, y, 724)
# ---- Anbau West: Memory, Minesweeper, Dame, Gomoku ----
AX0, AY0, AX1, AY1 = X0 + 4, Y0 + 49, X0 + 32, Y0 + 69
fill(AX0, AY0, AX1, AY1, 9224)
wall_rect(AX0, AY0, AX1, AY1, 'limestone wall'); AMID = X0 + 18
wall_line(AMID, AY0, AMID, AY1, 'limestone wall')
DOORS[(AX1, Y0 + 59)] = 'door'; DOORS[(AMID, Y0 + 59)] = 'door'
for x in range(AX1 + 1, ENT[0] - 2): ground(x, Y0 + 59, 724); ground(x, Y0 + 60, 724)
# Memory 6x4 (Teppich darunter)
mx, my = AX0 + 4, AY0 + 3
carpet(mx - 1, my - 1, mx + 6, my + 4, list(range(5578, 5587)))
L['memory'] = {'area': [mx, my, mx + 5, my + 3], 'spawn': [mx + 3, my + 5]}
# Minesweeper 10x9 auf hellem Boden
sx0, sy0 = AX0 + 2, AY0 + 10
fill(sx0, sy0, sx0 + 9, sy0 + 8, 406)
L['mines'] = {'area': [sx0, sy0, sx0 + 9, sy0 + 8], 'spawn': [sx0 + 4, sy0 - 1]}
# Dame 8x8 Schachbrett aus Marmor
cx0, cy0 = AMID + 3, AY0 + 2
for y in range(cy0 - 1, cy0 + 9):
    for x in range(cx0 - 1, cx0 + 9):
        inside = cx0 <= x < cx0 + 8 and cy0 <= y < cy0 + 8
        ground(x, y, (407 if (x + y) % 2 else 406) if inside else 9067)
L['dame'] = {'area': [cx0, cy0, cx0 + 7, cy0 + 7], 'spawn': [cx0 + 4, cy0 - 1]}
# Gomoku 11x7
gx0, gy0 = AMID + 2, AY0 + 12
fill(gx0, gy0, gx0 + 10, gy0 + 6, 9067)
carpet(gx0 - 1, gy0 - 1, gx0 + 11, gy0 + 7, list(range(5587, 5596)))
L['gomoku'] = {'area': [gx0, gy0, gx0 + 10, gy0 + 6], 'spawn': [gx0 + 5, gy0 + 7]}
for y in range(AY0 + 2, AY1 - 1, 4):
    for x in (AX0, AMID): WALLS and None
# ---- Bomberman-Arena (Ost) ----
BX_, BY_ = X0 + 52, Y0 + 51
BW, BH = 15, 13
fill(BX_ - 1, BY_ - 1, BX_ + BW, BY_ + BH, 724)
fill(BX_, BY_, BX_ + BW - 1, BY_ + BH - 1, 231)
wall_rect(BX_ - 1, BY_ - 1, BX_ + BW, BY_ + BH, 'stone wall')
DOORS[(BX_ + 7, BY_ + BH)] = 'door'
for y in range(BY_ + 1, BY_ + BH - 1, 2):
    for x in range(BX_ + 1, BX_ + BW - 1, 2): add(x, y, 1515)
L['bomber'] = {'area': [BX_, BY_, BX_ + BW - 1, BY_ + BH - 1], 'spawn': [BX_ + 7, BY_ + BH + 1], 'door': [BX_ + 7, BY_ + BH]}
for y in range(Y0 + 50, BY_ + BH + 3): ground(ENT[0] + 3, y, 724)
for x in range(ENT[0] + 3, BX_ + 8): ground(x, BY_ + BH + 2, 724)
for y in range(BY_ + BH + 1, BY_ + BH + 3): ground(BX_ + 7, y, 724)
# Fangen: ganzer Garten
L['tag'] = {'area': [X0 + 2, Y0 + 47, X0 + 97, Y0 + 71], 'spawn': [ENT[0] + 4, Y0 + 56]}
# Bäume & Büsche verteilt
trees = [2700, 2703, 2705, 2711, 2768, 2767, 2785, 2762, 2764, 2765]
occupied = set(M.keys())
for _ in range(260):
    x, y = random.randint(X0, X0 + W - 1), random.randint(Y0, Y0 + H - 1)
    if not is_grass(x, y): continue
    if BX0 - 2 <= x <= BX1 + 2 and BY0 - 2 <= y <= BY1 + 2: continue
    if fbx - 4 <= x <= fbx + 14 and fby - 4 <= y <= fby + 24: continue
    if AX0 - 2 <= x <= AX1 + 2 and AY0 - 2 <= y <= AY1 + 2: continue
    if BX_ - 3 <= x <= BX_ + BW + 2 and BY_ - 3 <= y <= BY_ + BH + 3: continue
    if not is_grass(x, y) or (x, y) in WALLS: continue
    if len(M[(x, y)]) > 1: continue
    if abs(x - ENT[0]) < 4: continue
    add(x, y, random.choice(trees))
# Rand: dichter Wald, damit man nicht ins Leere läuft
for x in range(X0, X0 + W):
    for y in (Y0, Y0 + 1, Y0 + H - 1, Y0 + H - 2):
        if is_grass(x, y) and len(M[(x, y)]) == 1: add(x, y, random.choice([2700, 2700, 2703, 2711]))
for y in range(Y0, Y0 + H):
    for x in (X0, X0 + 1, X0 + W - 1, X0 + W - 2):
        if is_grass(x, y) and len(M[(x, y)]) == 1: add(x, y, random.choice([2700, 2700, 2703, 2711]))
# Baufläche für spätere Spiele


place_walls()
# Wanddeko: Fackeln an Innenwänden
def hang(x, y, sid):
    if (x, y) in WALLS and DOORS.get((x, y)) is None: add(x, y, sid)
for x in range(BX0 + 2, BX1 - 1, 4):
    for y in (BY0, MIDY):
        if x not in (HALL_W, HALL_E): hang(x, y, 2059)
for y in range(BY0 + 2, BY1 - 1, 4):
    for x in (BX0, HALL_W, HALL_E): hang(x, y, 2061)
# Schilder (Tafeln) neben den Türen
def board_sign(x, y, text):
    if (x, y) in WALLS and DOORS.get((x, y)) is None:
        t = M.setdefault((x, y), []); t.append(1818); EXTRA[(x, y, len(t) - 1)] = {'text': text, 'fix': 1}
board_sign(HALL_W, Y0 + 13, 'LUDO ->  (west)')
board_sign(HALL_W, Y0 + 33, 'CHESS & REVERSI  (west)')
board_sign(HALL_E, Y0 + 13, 'MILL, TIC-TAC-TOE & CONNECT FOUR  (east)')
board_sign(HALL_E, Y0 + 33, 'LOUNGE: UNO, MAU MAU, SCHWIMMEN, BLACKJACK  (east)')
# farbige Wandteppiche im Ludo-Raum (Nordwand)
for k, sid in enumerate([1867, 1870, 1858, 1861]):
    x = R_LUDO[0] + 4 + k * 6
    while DOORS.get((x, BY0)): x += 1
    hang(x, BY0, sid)
borders()

# ---------------- Export ----------------
tiles = [None] * (W * H)
for (x, y), t in M.items():
    if not (X0 <= x < X0 + W and Y0 <= y < Y0 + H): continue
    out = []
    for k, sid in enumerate(t):
        cid = s2c.get(sid)
        if not cid: continue
        e = EXTRA.get((x, y, k))
        out.append({'id': cid, **e} if e else cid)
    tiles[(y - Y0) * W + (x - X0)] = out
json.dump({'x0': X0, 'y0': Y0, 'w': W, 'h': H, 'z': 7, 'tiles': tiles}, open(OUT + 'map.json', 'w'), separators=(',', ':'))
import hashlib
L['mapVersion'] = hashlib.md5(json.dumps(tiles).encode()).hexdigest()[:10]
json.dump(L, open(OUT + 'layout.json', 'w'), indent=1)
pickle.dump(M, open('/tmp/arcade_M.pkl', 'wb'))
print('ok', len(M), L)
