import asyncio, random
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1366,'height':820}); errs=[]
        def hook(pg,t): pg.on('pageerror', lambda e: errs.append(t+' '+str(e))); pg.on('console', lambda m: errs.append(t+' '+m.text) if m.type=='error' and '404' not in m.text else None)
        h = await ctx.new_page(); hook(h,'H')
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=CARD&name=Alex&fresh=1'); await h.wait_for_timeout(6000)
        pages=[h]
        for n in ['Kumpel','Dritter']:
            g = await ctx.new_page(); hook(g,n); await g.goto(f'http://localhost:8765/index.html?auto=join&net=bc&code=CARD&name={n}'); pages.append(g)
        await h.wait_for_timeout(4000)
        for pg in pages: await pg.evaluate("""() => { const o = window._client.ui.onGameState; window._client.ui.onGameState = op => { window._gs = window._gs || {}; window._gs[op.g] = op; o(op); }; }""")
        S = lambda pg, m: pg.evaluate("m => window._client.send(m)", m)
        async def st(pg, g): return await pg.evaluate(f"() => (window._gs||{{}})['{g}']")
        async def play(g, chooser, maxsteps=400):
            for pg in pages: await S(pg, {'r':'say','text':'/goto '+g})
            await h.wait_for_timeout(500)
            for pg in pages: await S(pg, {'r':'game','g':g,'a':'join'})
            await h.wait_for_timeout(300); await S(h, {'r':'game','g':g,'a':'start'}); await h.wait_for_timeout(400)
            for step in range(maxsteps):
                acted=False
                for pg in pages:
                    op = await st(pg, g)
                    if not op or not op.get('running'): continue
                    if op.get('turn') != op.get('me'): continue
                    m = chooser(op); m.update({'r':'game','g':g}); await S(pg, m); acted=True; await pg.wait_for_timeout(40); break
                op = await st(h, g)
                if op and not op.get('running') and step>2: return step, op.get('note')
                if not acted: await h.wait_for_timeout(80)
            return 'timeout', (await st(h,g) or {}).get('note')
        def uno_choose(op):
            top, col = op['top'], op['color']; ok=[c for c in op['hand'] if c['c']=='w' or c['c']==col or c['v']==top['v']]
            if op.get('drew'):
                last=op['hand'][-1]; return {'a':'play','card':last['id'],'color':'r'} if last in ok else {'a':'pass'}
            return {'a':'play','card':ok[0]['id'],'color':random.choice('rgby')} if ok else {'a':'draw'}
        def mm_choose(op):
            top, suit, pen = op['top'], op['suit'], op.get('penalty',0)
            def okc(c): return c['r']=='7' if pen else (c['r']=='J' and top['r']!='J') or c['s']==suit or c['r']==top['r']
            ok=[c for c in op['hand'] if okc(c)]
            if op.get('drew'):
                last=op['hand'][-1]; return {'a':'play','card':last['id'],'suit':'h'} if okc(last) else {'a':'pass'}
            return {'a':'play','card':ok[0]['id'],'suit':random.choice('cshd')} if ok else {'a':'draw'}
        def swim_choose(op):
            r=random.random()
            if r<0.15 and not op.get('knocker'): return {'a':'knock'}
            if r<0.6: return {'a':'swap','hand':random.randint(0,2),'table':random.randint(0,2)}
            if r<0.7: return {'a':'swapall'}
            return {'a':'pass'}
        def bj_choose(op):
            me=[x for x in op['hands'] if x['id']==op['me']][0]
            return {'a':'hit'} if me['value']<15 else {'a':'stand'}
        print('UNO', await play('uno', uno_choose))
        print('MAUMAU', await play('maumau', mm_choose))
        for k in range(4): print('SCHWIMMEN', await play('schwimmen', swim_choose))
        for k in range(3): print('BLACKJACK', await play('blackjack', bj_choose))
        await h.screenshot(path='/home/claude/shots/bj.png')
        await S(h, {'r':'say','text':'/goto schwimmen'}); await S(h, {'r':'game','g':'schwimmen','a':'start'}); await h.wait_for_timeout(500); await h.screenshot(path='/home/claude/shots/swim.png')
        await S(h, {'r':'say','text':'/goto maumau'}); await S(h, {'r':'game','g':'maumau','a':'start'}); await h.wait_for_timeout(500); await h.screenshot(path='/home/claude/shots/mm.png')
        await S(h, {'r':'say','text':'/goto uno'}); await S(h, {'r':'game','g':'uno','a':'start'}); await h.wait_for_timeout(500); await h.screenshot(path='/home/claude/shots/uno2.png')
        print('ERRORS', len(errs), errs[:20])
        await b.close()
asyncio.run(main())
