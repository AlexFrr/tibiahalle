import asyncio, random
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1280,'height':800})
        h = await ctx.new_page(); errs=[]
        h.on('pageerror', lambda e: errs.append('H '+str(e))); h.on('console', lambda m: errs.append('Hc '+m.text) if m.type=='error' else None)
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=T9&name=Alex'); await h.wait_for_timeout(5000)
        g = await ctx.new_page(); g.on('pageerror', lambda e: errs.append('G '+str(e)))
        await g.goto('http://localhost:8765/index.html?auto=join&net=bc&code=T9&name=Kumpel'); await g.wait_for_timeout(4000)
        for pg in (h,g): await pg.evaluate("m => window._client.send(m)", {'r':'say','text':'/goto schach'})
        await h.wait_for_timeout(800)
        # real mouse drags on host canvas
        box = await h.evaluate("() => { const r = document.getElementById('view').getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; }")
        L = await h.evaluate("() => window._client.layout()")
        cam = await h.evaluate("() => window._client.camera(performance.now())")
        def scr(tx,ty): return (box[0]+L['ox']+((tx*32-cam[0])+16)*L['s'], box[1]+L['oy']+((ty*32-cam[1])+16)*L['s'])
        for i in range(40):
            fx,fy = random.randint(33094,33101), random.choice([32841,32842,32847,32848, random.randint(32841,32848)])
            tx,ty = random.randint(33093,33102), random.randint(32840,32850)
            a=scr(fx,fy); c=scr(tx,ty)
            await h.mouse.move(*a); await h.mouse.down(); await h.mouse.move((a[0]+c[0])/2,(a[1]+c[1])/2, steps=3); await h.mouse.move(*c, steps=3); await h.mouse.up()
            await h.wait_for_timeout(80)
            print('drag',i,(fx,fy),'->',(tx,ty), flush=True)
        # guest drags via api
        for i in range(60):
            items = await g.evaluate("() => { const o=[]; for (const [k,t] of window._client.world.tiles) for (const i of t) if (i.id>=3535&&i.id<=3546) o.push([k,i.u]); return o; }")
            k,u = random.choice(items); x,y = map(int,k.split(','))
            print('g',i,k, flush=True)
            await g.evaluate("m => window._client.send(m)", {'r':'mv','u':u,'fx':x,'fy':y,'x':x+random.randint(-2,2),'y':y+random.randint(-2,2)})
        await h.wait_for_timeout(1500)
        await h.screenshot(path='/home/claude/crash_h.png')
        print('errors:', errs[:10])
        await b.close()
asyncio.run(main())
