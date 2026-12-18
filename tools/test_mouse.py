import asyncio, random, time
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        h = await b.new_page(viewport={'width':1280,'height':800}); errs=[]
        h.on('pageerror', lambda e: errs.append('H '+str(e)))
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=T7&name=Alex'); await h.wait_for_timeout(5000)
        await h.evaluate("m => window._client.send(m)", {'r':'say','text':'/goto schach'}); await h.wait_for_timeout(1000)
        box = await h.evaluate("() => { const r = document.getElementById('view').getBoundingClientRect(); return [r.x,r.y]; }")
        L = await h.evaluate("() => window._client.layout()")
        cam = await h.evaluate("() => window._client.camera(performance.now())")
        def scr(tx,ty): return (box[0]+L['ox']+((tx*32-cam[0])+16)*L['s'], box[1]+L['oy']+((ty*32-cam[1])+16)*L['s'])
        for i in range(30):
            fx,fy = random.randint(33094,33101), random.choice([32841,32842,32847,32848])
            tx,ty = random.randint(33094,33101), random.randint(32843,32846)
            a=scr(fx,fy); c=scr(tx,ty)
            try:
                async def drag():
                    await h.mouse.move(*a); await h.mouse.down(); await h.mouse.move(*c, steps=4); await h.mouse.up()
                await asyncio.wait_for(drag(), 6)
                await asyncio.wait_for(h.evaluate("() => 1"), 6)
            except Exception as e:
                print('HANG', i, (fx,fy),(tx,ty), repr(e), flush=True); break
            print('ok', i, flush=True) if i%10==0 else None
        print('errs', errs, flush=True)
        await b.close()
asyncio.run(main())
