import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1300,'height':800}); errs=[]
        h = await ctx.new_page(); h.on('pageerror', lambda e: errs.append(str(e)))
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=SAVE1&name=Alex&fresh=1'); await h.wait_for_timeout(6000)
        await h.evaluate("m => window._client.send(m)", {'r':'say','text':'/goto schach'}); await h.wait_for_timeout(500)
        pc = await h.evaluate("() => { for (const [k,t] of window._client.world.tiles) for (const i of t) if (i.id===3535) { const [x,y]=k.split(',').map(Number); return [x,y,i.u]; } }")
        await h.evaluate("m => window._client.send(m)", {'r':'move','from':{'k':'map','x':pc[0],'y':pc[1],'u':pc[2]},'to':{'k':'map','x':pc[0],'y':pc[1]-2},'count':1})
        await h.evaluate("m => window._client.send(m)", {'r':'move','from':{'k':'new','id':3031},'to':{'k':'cont'},'count':77})
        await h.wait_for_timeout(500); await h.evaluate("() => window._saveRoom()")
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=SAVE1&name=Alex'); await h.wait_for_timeout(6000)
        moved = await h.evaluate(f"() => {{ const t = window._client.world.tile({pc[0]},{pc[1]-2}); return t ? t.map(i=>i.id) : null; }}")
        inv = await h.evaluate("() => window._client.inv && window._client.inv.slots.back.items.map(i=>[i.id,i.n])")
        print('piece at new spot:', moved, 'backpack:', inv, 'errors', errs)
        await b.close()
asyncio.run(main())
