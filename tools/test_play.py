import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1280,'height':800})
        h = await ctx.new_page(); logs=[]
        h.on('console', lambda m: logs.append('H:'+m.type+': '+m.text)); h.on('pageerror', lambda e: logs.append('H ERR: '+str(e)))
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=TEST1&name=Alex')
        await h.wait_for_timeout(6000)
        g = await ctx.new_page()
        g.on('console', lambda m: logs.append('G:'+m.type+': '+m.text)); g.on('pageerror', lambda e: logs.append('G ERR: '+str(e)))
        await g.goto('http://localhost:8765/index.html?auto=join&net=bc&code=TEST1&name=Kumpel')
        await g.wait_for_timeout(6000)
        await h.screenshot(path='/home/claude/shot_host.png'); await g.screenshot(path='/home/claude/shot_guest.png')
        print('\n'.join(logs[:40]))
        await b.close()
asyncio.run(main())
