import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        h = await b.new_page(viewport={'width':1366,'height':820})
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=LD3&name=Alex&fresh=1'); await h.wait_for_timeout(6000)
        await h.evaluate("m => window._client.send(m)", {'r':'say','text':'/goto ludo'}); await h.wait_for_timeout(500)
        await h.evaluate("() => window._host.teleport(window._client.me, 1020, 1015)"); await h.wait_for_timeout(800)
        await h.screenshot(path='/home/claude/shots/ludo3.png')
        await b.close()
asyncio.run(main())
