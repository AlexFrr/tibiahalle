import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1280,'height':800})
        h = await ctx.new_page(); logs=[]
        h.on('console', lambda m: logs.append('H:'+m.type+': '+m.text)); h.on('pageerror', lambda e: logs.append('H ERR: '+str(e)))
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=T2&name=Alex'); await h.wait_for_timeout(5000)
        g = await ctx.new_page(); g.on('pageerror', lambda e: logs.append('G ERR: '+str(e)))
        await g.goto('http://localhost:8765/index.html?auto=join&net=bc&code=T2&name=Kumpel'); await g.wait_for_timeout(4000)
        send = lambda pg, js: pg.evaluate('m => window._client.send(m)', js)
        await send(h, {'r':'say','text':'/goto ludo'}); await send(g, {'r':'say','text':'/goto ludo'})
        await h.wait_for_timeout(800)
        await send(h, {'r':'say','text':'/ludo farbe rot'}); await send(g, {'r':'say','text':'/ludo farbe blau'})
        # walk a few steps with keyboard on guest
        await g.keyboard.down('ArrowLeft'); await g.wait_for_timeout(700); await g.keyboard.up('ArrowLeft')
        die = await h.evaluate('''() => { for (const [k,t] of window._client.world.tiles) for (const i of t) if (i.tag && i.tag.dice) return [k,i.u]; }''')
        print('die', die)
        x,y = map(int, die[0].split(','))
        for i in range(12):
            await send(h, {'r':'use','u':die[1],'x':x,'y':y}); await h.wait_for_timeout(600)
            roll = await h.evaluate('() => window._host.games[0].rolls.get(window._client.me)')
            if roll and roll['v']==6: break
        print('roll', roll)
        piece = await h.evaluate('''() => { for (const [k,t] of window._client.world.tiles) for (const i of t) if (i.tag && i.tag.color==='r') return [k,i.u]; }''')
        px,py = map(int, piece[0].split(','))
        await send(h, {'r':'use','u':piece[1],'x':px,'y':py}); await h.wait_for_timeout(1500)
        await send(h, {'r':'use','u':die[1],'x':x,'y':y}); await h.wait_for_timeout(700)
        await send(h, {'r':'use','u':piece[1],'x':33068,'y':32852}); await h.wait_for_timeout(2500)
        await send(g, {'r':'say','text':'hallo alex, los gehts!'}); await h.wait_for_timeout(300)
        await h.screenshot(path='/home/claude/shot_ludo.png')
        await send(h, {'r':'say','text':'/ludo figuren hd'}); await h.wait_for_timeout(500)
        await h.screenshot(path='/home/claude/shot_ludo_hd.png')
        await send(h, {'r':'say','text':'/ludo figuren krone'}); await h.wait_for_timeout(500)
        await g.screenshot(path='/home/claude/shot_ludo_krone.png')
        print('\n'.join(l for l in logs if 'ERR' in l or 'error' in l)[:3000])
        await b.close()
asyncio.run(main())
