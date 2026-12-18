import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1366,'height':820}); errs=[]
        h = await ctx.new_page(); h.on('pageerror', lambda e: errs.append(str(e)))
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=DND&name=Alex&fresh=1'); await h.wait_for_timeout(6000)
        g = await ctx.new_page(); await g.goto('http://localhost:8765/index.html?auto=join&net=bc&code=DND&name=Kumpel'); await g.wait_for_timeout(4000)
        S = lambda pg, m: pg.evaluate("m => window._client.send(m)", m)
        for pg in (h,g): await S(pg, {'r':'say','text':'/goto uno'}); await S(pg, {'r':'game','g':'uno','a':'join'})
        await h.wait_for_timeout(300); await S(h, {'r':'game','g':'uno','a':'start'}); await h.wait_for_timeout(600)
        # whose turn? find page with draggable cards
        for pg,name in ((h,'Alex'),(g,'Kumpel')):
            n = await pg.locator('#gwBody .chand .unocard.can').count()
            print(name, 'draggable cards', n)
            if n:
                before = await pg.locator('#gwBody .chand .unocard').count()
                await pg.locator('#gwBody .chand .unocard.can').first.drag_to(pg.locator('#gwBody .cpile'))
                await pg.wait_for_timeout(600)
                after = await pg.locator('#gwBody .chand .unocard').count()
                print('hand', before, '->', after, '| note:', await pg.inner_text('#gwBody .cnote'))
                # wild card color picker?
                if await pg.locator('.unopick').count(): await pg.locator('.unopick button').first.click(); await pg.wait_for_timeout(500); print('picked color, hand now', await pg.locator('#gwBody .chand .unocard').count())
                # try clicking deck when not my turn on other page
        other = g if n else h
        print('other can drag:', await other.locator('#gwBody .chand .unocard.can').count())
        print('errors', errs)
        await b.close()
asyncio.run(main())
