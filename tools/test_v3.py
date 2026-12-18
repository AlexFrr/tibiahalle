import asyncio, json, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1366,'height':800})
        h = await ctx.new_page(); logs=[]
        h.on('console', lambda m: logs.append('H:'+m.type+': '+m.text) if m.type in ('error','warning') else None); h.on('pageerror', lambda e: logs.append('H ERR: '+str(e)))
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=V3&name=Alex&fresh=1'); await h.wait_for_timeout(6000)
        g = await ctx.new_page(); g.on('pageerror', lambda e: logs.append('G ERR: '+str(e))); g.on('console', lambda m: logs.append('G:'+m.text) if m.type=='error' else None)
        await g.goto('http://localhost:8765/index.html?auto=join&net=bc&code=V3&name=Kumpel'); await g.wait_for_timeout(4000)
        send = lambda pg, m: pg.evaluate('m => window._client.send(m)', m)
        await send(g, {'r':'say','text':'hello there friend'})
        await h.wait_for_timeout(500)
        await h.screenshot(path='/home/claude/v3_host.png')
        await send(h, {'r':'say','text':'/goto ludo'}); await send(g, {'r':'say','text':'/goto ludo'}); await h.wait_for_timeout(1200)
        await h.screenshot(path='/home/claude/v3_ludo.png')
        await send(h, {'r':'say','text':'/i 2160, 50'}); await send(h, {'r':'say','text':'/i magic plate armor'}); await h.wait_for_timeout(600)
        await h.screenshot(path='/home/claude/v3_items.png')
        print('\n'.join(logs[:30]))
        await b.close()
asyncio.run(main())
