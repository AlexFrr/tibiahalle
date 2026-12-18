import asyncio, random, time
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        h = await b.new_page(viewport={'width':1280,'height':800}); errs=[]
        h.on('pageerror', lambda e: errs.append('H '+str(e)))
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=T8&name=Alex'); await h.wait_for_timeout(5000)
        await h.evaluate("m => window._client.send(m)", {'r':'say','text':'/goto 4gewinnt'}); await h.wait_for_timeout(800)
        for i in range(60):
            pile = await h.evaluate("() => { for (const [k,t] of window._client.world.tiles) for (const i of t) if (i.id===100021 && k==='33104,32858') return [k,i.u,i.n||1]; }")
            if not pile: print('pile empty at', i); break
            x,y = map(int,pile[0].split(',')); col = random.choice([33105,33105,33106])
            try:
                await asyncio.wait_for(h.evaluate("m => window._client.send(m)", {'r':'mv','u':pile[1],'fx':x,'fy':y,'x':col,'y':32857}), 5)
                await asyncio.wait_for(h.evaluate("() => 1"), 5)
            except Exception as e:
                print('HANG at', i, pile, col, flush=True); break
        print('errs', errs)
        await b.close()
asyncio.run(main())
