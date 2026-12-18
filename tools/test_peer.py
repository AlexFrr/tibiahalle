import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        c1 = await b.new_context(viewport={'width':1300,'height':800}); c2 = await b.new_context(viewport={'width':1300,'height':800})
        h = await c1.new_page(); g = await c2.new_page(); logs=[]
        for pg,t in ((h,'H'),(g,'G')):
            pg.on('console', lambda m, t=t: logs.append(t+': '+m.text)); pg.on('pageerror', lambda e, t=t: logs.append(t+' ERR '+str(e)))
        code='TPX'+str(__import__('random').randint(100,999))
        await h.goto(f'http://localhost:8765/index.html?auto=host&code={code}&name=Alex&fresh=1'); await h.wait_for_timeout(9000)
        print('host conninfo:', (await h.inner_text('#connInfo'))[:200])
        await g.goto(f'http://localhost:8765/index.html?auto=join&code={code}&name=Kumpel'); await g.wait_for_timeout(12000)
        print('guest err:', await g.inner_text('#startErr'))
        n = await g.evaluate("() => window._client ? window._client.world.creatures.size : -1"); print('guest sees creatures:', n)
        if n > 0:
            await g.evaluate("m => window._client.send(m)", {'r':'say','text':'hi via peerjs'}); await h.wait_for_timeout(1500)
            print('host log:', (await h.inner_text('#chatlog'))[-200:])
        print('\n'.join(l for l in logs if 'ERR' in l or 'rror' in l)[:1500])
        await b.close()
asyncio.run(main())
