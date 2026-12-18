import asyncio, random, time
from playwright.async_api import async_playwright
DUR = 90
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1366,'height':820})
        errs=[]
        def hook(pg, t): pg.on('pageerror', lambda e: errs.append(t+' PAGEERR '+str(e))); pg.on('console', lambda m: errs.append(t+' '+m.text) if m.type=='error' and '404' not in m.text else None)
        h = await ctx.new_page(); hook(h,'H')
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=STR&name=Alex&fresh=1'); await h.wait_for_timeout(6000)
        pages=[h]
        for n in ['B','C','D']:
            g = await ctx.new_page(); hook(g,n); await g.goto(f'http://localhost:8765/index.html?auto=join&net=bc&code=STR&name={n}'); pages.append(g)
        await h.wait_for_timeout(4000)
        games = ['ludo','schach','muehle','reversi','ttt','4gewinnt','fussball','uno','maumau','schwimmen','blackjack','memory','mines','dame','gomoku','bomber']
        await h.evaluate('''() => { const H = window._host; const orig = H.handle.bind(H); window._slow = []; H.handle = (pid, m) => { const t = performance.now(); orig(pid, m); const d = performance.now() - t; if (d > 40) window._slow.push([Math.round(d), JSON.stringify(m).slice(0, 120)]); };
          const C = window._client; const oo = C.onOp.bind(C); window._slowOp = []; C.onOp = op => { const t = performance.now(); oo(op); const d = performance.now() - t; if (d > 30) window._slowOp.push([Math.round(d), op.t]); };
          let last = performance.now(); window._frames = []; const f = () => { const n = performance.now(); if (n - last > 150) window._frames.push(Math.round(n - last)); last = n; requestAnimationFrame(f); }; requestAnimationFrame(f); }''')
        t0=time.time(); actions=0; fps=[]
        async def act(pg):
            nonlocal actions
            r = random.random()
            if r < 0.15: await pg.evaluate("m => window._client.send(m)", {'r':'say','text':'/goto '+random.choice(games)})
            elif r < 0.45:
                await pg.evaluate("""() => { const c=window._client; const me=c.my; if(!me) return; const t=[]; for (let dy=-5; dy<=5; dy++) for (let dx=-6; dx<=6; dx++) { const it=c.world.topMovable(me.x+dx, me.y+dy); if (it) t.push([me.x+dx,me.y+dy,it]); }
                   if (!t.length) return; const [x,y,it]=t[Math.floor(Math.random()*t.length)]; c.send({r:'move', from:{k:'map',x,y,u:it.u}, to:{k:'map',x:x+Math.floor(Math.random()*5)-2,y:y+Math.floor(Math.random()*5)-2}, count: Math.ceil(Math.random()*3)}); }""")
            elif r < 0.65:
                await pg.evaluate("""() => { const c=window._client; const me=c.my; if(!me) return; const x=me.x+Math.floor(Math.random()*9)-4, y=me.y+Math.floor(Math.random()*7)-3; const it=c.world.topUsable(x,y); if (it && !(it.tag && it.tag.lever && it.tag.lever.action==='reset' && Math.random()<0.8)) c.send({r:'use',u:it.u,x,y,alt:Math.random()<0.1}); }""")
            elif r < 0.85:
                key = random.choice(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyQ','KeyE','KeyZ','KeyC'])
                await pg.keyboard.down(key); await pg.wait_for_timeout(random.randint(100,700)); await pg.keyboard.up(key)
            elif r < 0.9: await pg.evaluate("m => window._client.send(m)", {'r':'say','text':random.choice(['hi','lol','gg','UNO!','nice move','ääh ök ß'])})
            elif r < 0.93: await pg.evaluate("m => window._client.send(m)", {'r':'act'})
            elif r < 0.96: await pg.evaluate("m => window._client.send(m)", {'r':'game','g':random.choice(['uno','maumau','schwimmen','blackjack']),'a':random.choice(['join','start','draw','pass','leave','hit','stand','knock','swapall','swap','play'])})
            else: await pg.evaluate("() => { const c=window._client; const me=c.my; if(!me) return; c.walkTo(me.x+Math.floor(Math.random()*21)-10, me.y+Math.floor(Math.random()*15)-7); }")
            actions+=1
        while time.time()-t0 < DUR:
            await asyncio.gather(*[act(pg) for pg in pages])
            if int(time.time()-t0) % 10 == 0: fps.append(await h.evaluate("() => window._client.fps"))
        # consistency check: compare host world vs guest world tiles
        diff = await pages[1].evaluate("() => { const hw = null; return 0; }")
        hs = await h.evaluate("() => { const w=window._host.world; let n=0; for (const [k,t] of w.tiles) n += t.length; return [n, w.creatures.size]; }")
        gs = []
        for pg in pages:
            gs.append(await pg.evaluate("() => { const w=window._client.world; let n=0; for (const [k,t] of w.tiles) n += t.length; return [n, w.creatures.size]; }"))
        print('actions', actions, 'fps samples', fps)
        print('host items/creatures', hs, 'clients', gs)
        print('slow host:', await h.evaluate("() => window._slow.sort((a,b)=>b[0]-a[0]).slice(0,12)"))
        print('slow ops:', await h.evaluate("() => window._slowOp.sort((a,b)=>b[0]-a[0]).slice(0,10)"))
        print('long frames:', await h.evaluate("() => window._frames.sort((a,b)=>b-a).slice(0,15)"))
        print('ERRORS', len(errs)); print('\n'.join(errs[:30]))
        await h.screenshot(path='/home/claude/shots/stress.png')
        await b.close()
asyncio.run(main())
