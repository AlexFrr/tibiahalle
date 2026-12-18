import asyncio
from playwright.async_api import async_playwright
from PIL import Image
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        h = await b.new_page(viewport={'width':1366,'height':820}); errs=[]
        h.on('pageerror', lambda e: errs.append(str(e))); h.on('console', lambda m: errs.append(m.text) if m.type=='error' and '404' not in m.text else None)
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=V6A&name=Alex&fresh=1'); await h.wait_for_timeout(6000)
        S = lambda m: h.evaluate("m => window._client.send(m)", m)
        await S({'r':'say','text':'/goto chess'}); await h.wait_for_timeout(600)
        ims=[]
        for st in ['tibia','wood','marble','gold']:
            await S({'r':'say','text':'/skin chess '+st}); await h.wait_for_timeout(500)
            await h.screenshot(path='/tmp/c.png'); ims.append(Image.open('/tmp/c.png').crop((300,20,860,420)))
        for g,st in [('mill','pearls'),('ttt','gems'),('c4','coins'),('dame','chess'),('gomoku','coins'),('reversi','stones')]:
            await S({'r':'say','text':f'/skin {g} {st}'}); await h.wait_for_timeout(200)
        W=Image.new('RGB',(1120,800)); 
        for i,im in enumerate(ims): W.paste(im,((i%2)*560,(i//2)*400))
        W.save('/home/claude/shots/chess_sets.png')
        # doors: find a door near entrance
        door = await h.evaluate("""() => { const ex = window._host.extra.doors; for (const [k,t] of window._client.world.tiles) for (const i of t) if (ex[i.id]) { const [x,y]=k.split(',').map(Number); return [x,y,i.u,i.id]; } }""")
        print('door', door)
        await S({'r':'say','text':'/goto ludo'}); await h.wait_for_timeout(300)
        await h.evaluate(f"() => window._host.teleport(window._client.me, {door[0]}, {door[1]+1})"); await h.wait_for_timeout(500)
        await S({'r':'use','u':door[2],'x':door[0],'y':door[1]}); await h.wait_for_timeout(300)
        d2 = await h.evaluate(f"() => window._client.world.tile({door[0]},{door[1]}).map(i=>i.id)"); print('after close', d2, 'walkable', await h.evaluate(f"() => window._client.world.walkable({door[0]},{door[1]})"))
        await S({'r':'use','u':door[2],'x':door[0],'y':door[1]}); await h.wait_for_timeout(300)
        print('after open walkable', await h.evaluate(f"() => window._client.world.walkable({door[0]},{door[1]})"))
        await h.evaluate(f"() => window._host.teleport(window._client.me, {door[0]}, {door[1]})"); await h.wait_for_timeout(300)
        await S({'r':'use','u':door[2],'x':door[0],'y':door[1]}); await h.wait_for_timeout(300)
        print('close while standing:', await h.evaluate(f"() => window._client.world.tile({door[0]},{door[1]}).map(i=>i.id)"))
        await S({'r':'say','text':'/goto mill'}); await h.wait_for_timeout(500)
        await h.screenshot(path='/home/claude/shots/mill_pearls.png')
        print('errors', errs)
        await b.close()
asyncio.run(main())
