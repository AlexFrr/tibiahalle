import asyncio, json, random
from playwright.async_api import async_playwright
SHOTS = '/home/claude/shots/'
async def main():
    import os; os.makedirs(SHOTS, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1366,'height':820})
        errs=[]
        def hook(pg, tag):
            pg.on('pageerror', lambda e: errs.append(tag+' PAGEERR '+str(e)))
            pg.on('console', lambda m: errs.append(tag+' '+m.text) if m.type=='error' and '404' not in m.text else None)
        h = await ctx.new_page(); hook(h,'H')
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=ALL&name=Alex&fresh=1'); await h.wait_for_timeout(6000)
        gs=[]
        for n in ['Kumpel','Dritter']:
            g = await ctx.new_page(); hook(g,n[0]); await g.goto(f'http://localhost:8765/index.html?auto=join&net=bc&code=ALL&name={n}'); gs.append(g)
        await h.wait_for_timeout(4000)
        S = lambda pg, m: pg.evaluate('m => window._client.send(m)', m)
        find = lambda pg, cond: pg.evaluate('(c) => { const o=[]; for (const [k,t] of window._client.world.tiles) for (const i of t) if (eval(c)) { const [x,y]=k.split(",").map(Number); o.push({x,y,u:i.u,id:i.id,n:i.n||1}); } return o; }', cond)
        async def shot(name, pg=h): await pg.screenshot(path=SHOTS+name+'.png')
        # --- UNO ---
        for pg in [h]+gs: await S(pg, {'r':'say','text':'/goto uno'})
        await h.wait_for_timeout(800)
        for pg in [h]+gs: await S(pg, {'r':'game','g':'uno','a':'join'})
        await h.wait_for_timeout(300)
        await S(h, {'r':'game','g':'uno','a':'start'}); await h.wait_for_timeout(500)
        for rnd in range(40):
            for pg in [h]+gs:
                st = await pg.evaluate("() => window._unoLast || null")
        await shot('uno_host')
        # play automatically: each client plays first playable card or draws
        await h.evaluate("""() => {}""")
        for pg in [h]+gs:
            await pg.evaluate("""() => { const orig = window._client.ui.onGameState; window._client.ui.onGameState = (op) => { window._unoLast = op; orig(op); }; }""")
        for pg in [h]+gs: await S(pg, {'r':'game','g':'uno','a':'join'})
        await h.wait_for_timeout(400)
        for step in range(120):
            moved=False
            for pg in [h]+gs:
                op = await pg.evaluate("() => window._unoLast")
                if not op or not op.get('running') or op.get('turn') != await pg.evaluate("() => window._client.me"): continue
                top=op['top']; color=op['color']
                card = next((c for c in op['hand'] if c['c']=='w' or c['c']==color or c['v']==top['v']), None)
                if op.get('drew'):
                    last=op['hand'][-1]
                    if last['c']=='w' or last['c']==color or last['v']==top['v']: await S(pg, {'r':'game','g':'uno','a':'play','card':last['id'],'color':'r'})
                    else: await S(pg, {'r':'game','g':'uno','a':'pass'})
                elif card: await S(pg, {'r':'game','g':'uno','a':'play','card':card['id'],'color':random.choice('rgby')})
                else: await S(pg, {'r':'game','g':'uno','a':'draw'})
                moved=True; await pg.wait_for_timeout(60); break
            if not moved: await h.wait_for_timeout(100)
            op = await h.evaluate("() => window._unoLast")
            if op and not op.get('running') and step>5: print('uno ended at step', step, op.get('note')); break
        await shot('uno_after'); await shot('uno_guest', gs[0])
        # --- Memory ---
        await S(h, {'r':'say','text':'/goto memory'}); await h.wait_for_timeout(700)
        cards = await find(h, "i.tag && i.tag.card")
        for c in cards[:6]: await S(h, {'r':'use','u':c['u'],'x':c['x'],'y':c['y']}); await h.wait_for_timeout(250)
        await shot('memory')
        await h.wait_for_timeout(1500)
        # --- Mines ---
        await S(h, {'r':'say','text':'/goto mines'}); await h.wait_for_timeout(700)
        cells = await find(h, "i.tag && i.tag.cell")
        c = cells[len(cells)//2]; await S(h, {'r':'use','u':c['u'],'x':c['x'],'y':c['y']}); await h.wait_for_timeout(400)
        c = cells[3]; await S(h, {'r':'use','u':c['u'],'x':c['x'],'y':c['y'],'alt':True}); await h.wait_for_timeout(300)
        await shot('mines')
        # --- Dame + Gomoku ---
        await S(h, {'r':'say','text':'/goto dame'}); await h.wait_for_timeout(700); await shot('dame')
        await S(h, {'r':'say','text':'/goto gomoku'}); await h.wait_for_timeout(700)
        w = (await find(h, "i.id===100041"))[0]; bl = (await find(h, "i.id===100042"))[0]
        area = await h.evaluate("() => window._host.games.find(g=>g.id==='gomoku').area")
        for k in range(5):
            await S(h, {'r':'move','from':{'k':'map','x':w['x'],'y':w['y'],'u':w['u']},'to':{'k':'map','x':area[0]+1+k,'y':area[1]+2},'count':1}); await h.wait_for_timeout(120)
            if k<4: await S(gs[0], {'r':'move','from':{'k':'map','x':bl['x'],'y':bl['y'],'u':bl['u']},'to':{'k':'map','x':area[0]+1+k,'y':area[1]+3},'count':1}); await h.wait_for_timeout(120)
        await shot('gomoku')
        # --- Bomberman ---
        for pg in [h]+gs: await S(pg, {'r':'say','text':'/goto bomber'})
        await h.wait_for_timeout(800)
        lev = (await find(h, "i.tag && i.tag.lever && i.tag.lever.game==='bomber'"))[0]
        await S(h, {'r':'use','u':lev['u'],'x':lev['x'],'y':lev['y']}); await h.wait_for_timeout(1500)
        await h.keyboard.press('Space'); await h.wait_for_timeout(500)
        await h.keyboard.down('ArrowRight'); await h.wait_for_timeout(600); await h.keyboard.up('ArrowRight')
        await shot('bomber1'); await h.wait_for_timeout(2500); await shot('bomber2')
        # --- Tag ---
        await S(h, {'r':'say','text':'/tag start'}); await h.wait_for_timeout(1500); await S(h, {'r':'say','text':'/tag stop'})
        # --- inventory / creative ---
        await S(h, {'r':'move','from':{'k':'new','id':3031},'to':{'k':'cont'},'count':100})
        await S(h, {'r':'move','from':{'k':'new','id':3366},'to':{'k':'slot','s':'body'},'count':1})
        await S(h, {'r':'move','from':{'k':'new','id':3366},'to':{'k':'slot','s':'head'},'count':1})
        await h.wait_for_timeout(300)
        await S(h, {'r':'move','from':{'k':'cont','i':0},'to':{'k':'map','x':0,'y':0},'count':5})
        me = await h.evaluate("() => { const c=window._client.my; return [c.x,c.y]; }")
        await S(h, {'r':'move','from':{'k':'cont','i':0},'to':{'k':'map','x':me[0]+1,'y':me[1]},'count':5}); await h.wait_for_timeout(300)
        await h.evaluate("() => document.getElementById('btnCreative').click()"); await h.wait_for_timeout(800)
        await shot('creative')
        # outfit window
        await h.evaluate("() => document.getElementById('creativeWin').classList.add('hidden')")
        await h.evaluate("() => document.getElementById('btnOutfit').click()"); await h.wait_for_timeout(800); await shot('outfitwin')
        await h.evaluate("() => { document.getElementById('ofMount').value='370'; document.getElementById('ofMount').onchange(); document.getElementById('ofOk').click(); }"); await h.wait_for_timeout(800)
        await shot('mounted')
        # push guest
        gpos = await gs[0].evaluate("() => { const c=window._client.my; return [c.id,c.x,c.y]; }")
        await S(h, {'r':'push','id':gpos[0],'x':gpos[1]+1,'y':gpos[2]}); await h.wait_for_timeout(500)
        print('ERRORS:', len(errs)); print('\n'.join(errs[:40]))
        await b.close()
asyncio.run(main())
