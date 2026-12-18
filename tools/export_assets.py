# Exportiert Map-Ausschnitt, Itemnamen und Outfits aus den OT-Dateien
import tibialib as T, json, re, sys
U = '/mnt/user-data/uploads/'
OUT = '/home/claude/tibiahalle/app/assets/'
X0, Y0, X1, Y1, Z = 33055, 32805, 33134, 32869, 7
s2c, fl = T.load_items_otb(U+'forgottenserver-1.2/data/items/items.otb')
xml = open(U+'forgottenserver-1.2/data/items/items.xml', encoding='latin1').read()
names = {}
for m in re.finditer(r'<item (?:id="(\d+)"|fromid="(\d+)" toid="(\d+)")[^>]*?(?:article="([^"]*)")?[^>]*?name="([^"]*)"', xml):
    a, b, c, art, n = m.groups()
    rng = [int(a)] if a else range(int(b), int(c)+1)
    for sid in rng:
        cid = s2c.get(sid)
        if cid and cid not in names: names[cid] = ((art + ' ') if art else '') + n
tiles = T.load_otbm_region(U+'forgottenserver-1.2/data/world/forgotten.otbm', X0, Y0, X1, Y1, {Z})
W, H = X1-X0+1, Y1-Y0+1
arr = [None]*(W*H)
for (x, y, z), t in tiles.items():
    items = []
    for it in t['items']:
        cid = s2c.get(it['id'])
        if not cid: continue
        e = {'id': cid}
        if it.get('count', 1) > 1: e['n'] = it['count']
        if 'text' in it: e['text'] = it['text']
        items.append(e if len(e) > 1 else cid)
    arr[(y-Y0)*W + (x-X0)] = items
json.dump({'x0': X0, 'y0': Y0, 'w': W, 'h': H, 'z': Z, 'tiles': arr}, open(OUT+'map.json', 'w'), separators=(',', ':'))
json.dump(names, open(OUT+'names.json', 'w'), separators=(',', ':'))
ox = open(U+'forgottenserver-1.2/data/XML/outfits.xml').read()
fem = {}; male = {}
for m in re.finditer(r'type="(\d)" looktype="(\d+)" name="([^"]+)"', ox):
    (fem if m.group(1) == '0' else male)[m.group(3)] = int(m.group(2))
outfits = [{'name': n, 'm': male.get(n), 'f': fem.get(n)} for n in male] + [{'name': n, 'm': None, 'f': fem[n]} for n in fem if n not in male]
json.dump(outfits, open(OUT+'outfits.json', 'w'), indent=0)
# Server->Client IDs, die der Code braucht
need = {'lever_l': 1945, 'lever_r': 1946, 'die1': 5792, 'pearl_w': 2143, 'pearl_b': 2144, 'ruby': 2147, 'sapphire': 2146, 'emerald': 2149, 'topaz': 9970, 'amethyst': 2150,
        'bp_green': 1998, 'bp_yellow': 1999, 'bp_red': 2000, 'bp_blue': 2002, 'ludo_g': 26378, 'ludo_y': 26379, 'ludo_r': 26380, 'ludo_b': 26381,
        'football': 10017, 'forcefield': 1387, 'reversi_a': 2624, 'reversi_b': 2625, 'gold_coin': 2148, 'platinum_coin': 2152, 'present': 1990,
        'w_pawn': 2626, 'w_rook': 2627, 'w_knight': 2628, 'w_bishop': 2629, 'w_queen': 2630, 'w_king': 2631, 'b_pawn': 2632, 'b_rook': 2633, 'b_knight': 2634, 'b_bishop': 2635, 'b_queen': 2636, 'b_king': 2637,
        'mill_board0': 967, 'ttt0': 1016, 'chess_board': 965, 'rift_carpet': 25392, 'void_carpet': 26193, 'white_marble': 406, 'wood_floor': 9067, 'stone_floor': 413}
ids = {k: s2c[v] for k, v in need.items()}
json.dump(ids, open(OUT+'ids.json', 'w'), indent=1)
print('tiles', sum(1 for a in arr if a), 'names', len(names), 'outfits', len(outfits)); print(ids)
