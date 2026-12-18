# Zusatzdaten: Mounts, Ausrüstungs-Slots, Container, Server->Client-IDs, Kategorien fürs Creative-Menü
import pickle, re, json
U='/mnt/user-data/uploads/'
s2c,dat,names=pickle.load(open('/tmp/cat_cache.pkl','rb'))
xml=open(U+'forgottenserver-1.2/data/items/items.xml',encoding='latin1').read()
slots={}; conts={}
for m in re.finditer(r'<item (?:id="(\d+)"|fromid="(\d+)" toid="(\d+)")[^>]*?>(.*?)</item>', xml, re.S):
    a,b,c,body=m.groups(); rng=[int(a)] if a else range(int(b),int(c)+1)
    st=re.search(r'key="slotType" value="([^"]+)"',body); wt=re.search(r'key="weaponType" value="([^"]+)"',body); cs=re.search(r'key="containerSize" value="(\d+)"',body)
    for sid in rng:
        cid=s2c.get(sid)
        if not cid: continue
        if st: slots[cid]={'two-handed':'two','necklace':'neck','backpack':'back'}.get(st.group(1),st.group(1))
        elif wt: slots[cid]='ammo' if wt.group(1)=='ammunition' else 'hand'
        if cs: conts[cid]=int(cs.group(1))
mx=open(U+'forgottenserver-1.2/data/XML/mounts.xml').read()
mounts=[{'name':n,'type':int(c)} for c,n in re.findall(r'clientid="(\d+)" name="([^"]+)"',mx) if int(c) in dat['outfit']]
NAT=re.compile(r'tree|bush|flower|grass|fern|plant|stone|rock|mushroom')
cats={}
for cid,t in dat['item'].items():
    a=t['attrs']; g=t['groups'][0]
    if not any(g['spr']): continue
    if cid in slots: c='equipment'
    elif a.get('container'): c='containers'
    elif 'ground' in a: c='grounds'
    elif a.get('groundBorder'): c='borders'
    elif a.get('onBottom') and a.get('notWalkable'): c='walls'
    elif a.get('pickupable'): c='items'
    elif a.get('hangable') or a.get('hookSouth') or a.get('hookEast'): c='decoration'
    elif not a.get('notMoveable'): c='furniture'
    else: c='decoration'
    cats.setdefault(c,[]).append(cid)
# Türpaare (zu <-> offen) aus den RME-Wandpinseln
WX=open('/tmp/rme/data/1098/walls.xml').read(); doors={}
for prev, cur in zip(re.findall(r'<door id="(\d+)" type="(normal|locked|quest|magic)" open="(\w+)"', WX)[:-1], re.findall(r'<door id="(\d+)" type="(normal|locked|quest|magic)" open="(\w+)"', WX)[1:]):
    if prev[1] == cur[1] and prev[2] == 'false' and cur[2] == 'true':
        a, b = s2c.get(int(prev[0])), s2c.get(int(cur[0]))
        if a and b: doors[a] = b; doors[b] = a
c2s={}
for s,c in s2c.items(): c2s.setdefault(c,s)
json.dump({'doors':{str(k):v for k,v in doors.items()},'mounts':mounts,'slots':slots,'containers':conts,'s2c':{str(k):v for k,v in s2c.items()},'cats':cats}, open('/home/claude/tibiahalle/app/assets/extra.json','w'), separators=(',',':'))
print('doors',len(doors),len(mounts), len(slots), len(conts), {k:len(v) for k,v in cats.items()})
