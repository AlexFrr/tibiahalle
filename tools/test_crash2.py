import asyncio, random, time
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1280,'height':800})
        h = await ctx.new_page(); errs=[]
        h.on('pageerror', lambda e: errs.append('H '+str(e)))
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=T9&name=Alex'); await h.wait_for_timeout(5000)
        await h.evaluate("m => window._client.send(m)", {'r':'say','text':'/goto schach'}); await h.wait_for_timeout(800)
        for i in range(40):
            items = await h.evaluate("() => { const o=[]; for (const [k,t] of window._client.world.tiles) for (const i of t) if (i.id>=3535&&i.id<=3546) o.push([k,i.u]); return o; }")
            k,u = random.choice(items); x,y = map(int,k.split(','))
            tx,ty = x+random.randint(-2,2), y+random.randint(-2,2)
            t0=time.time()
            try:
                await asyncio.wait_for(h.evaluate("m => window._client.send(m)", {'r':'mv','u':u,'fx':x,'fy':y,'x':tx,'y':ty}), 5)
                await asyncio.wait_for(h.evaluate("() => 1"), 5)
            except Exception as e:
                print('HANG at', i, (x,y),'->',(tx,ty), flush=True); break
        print('done api', errs, flush=True)
        await b.close()
asyncio.run(main())
