import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1366,'height':820}); errs=[]
        h = await ctx.new_page(); h.on('pageerror', lambda e: errs.append(str(e)))
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=UI1&name=Alex&fresh=1'); await h.wait_for_timeout(6000)
        S = lambda m: h.evaluate("m => window._client.send(m)", m)
        await S({'r':'say','text':'/goto ttt'}); await h.wait_for_timeout(600)
        L = await h.evaluate("() => window._client.layout()"); 
        async def scr(tx,ty):
            cam = await h.evaluate("() => window._client.camera(performance.now())")
            box = await h.evaluate("() => { const r=document.getElementById('view').getBoundingClientRect(); return [r.x,r.y]; }")
            return (box[0]+L['ox']+((tx*32-cam[0])+16)*L['s'], box[1]+L['oy']+((ty*32-cam[1])+16)*L['s'])
        pile = await h.evaluate("() => { for (const [k,t] of window._client.world.tiles) for (const i of t) if (i.id===100031 && i.n===10) { const [x,y]=k.split(',').map(Number); return [x,y]; } }")
        me = await h.evaluate("() => [window._client.my.x, window._client.my.y]")
        # 1) drag pile without modifier -> count dialog
        a = await scr(*pile); t = await scr(pile[0]+2, pile[1])
        await h.mouse.move(*a); await h.mouse.down(); await h.mouse.move(*t, steps=6); await h.mouse.up(); await h.wait_for_timeout(300)
        vis = await h.evaluate("() => !document.getElementById('modal').classList.contains('hidden')"); print('count dialog visible:', vis)
        await h.fill('#cntN', '2'); await h.keyboard.press('Enter'); await h.wait_for_timeout(300)
        print('pile after:', await h.evaluate(f"() => window._client.world.tile({pile[0]},{pile[1]}).map(i=>[i.id,i.n||1])"), 'target:', await h.evaluate(f"() => window._client.world.tile({pile[0]+2},{pile[1]}).map(i=>[i.id,i.n||1])"))
        # 2) ctrl drag whole rest into backpack
        a = await scr(*pile); slot = await h.evaluate("() => { const r=document.querySelector('#cont .ccell').getBoundingClientRect(); return [r.x+18,r.y+18]; }")
        await h.keyboard.down('Control'); await h.mouse.move(*a); await h.mouse.down(); await h.mouse.move(*slot, steps=8); await h.mouse.up(); await h.keyboard.up('Control'); await h.wait_for_timeout(400)
        print('backpack:', await h.evaluate("() => window._client.inv.slots.back.items.map(i=>[i.id,i.n||1])"))
        # 3) drag from backpack onto map with shift (1)
        t = await scr(me[0]+1, me[1])
        await h.keyboard.down('Shift'); await h.mouse.move(*slot); await h.mouse.down(); await h.mouse.move(*t, steps=8); await h.mouse.up(); await h.keyboard.up('Shift'); await h.wait_for_timeout(400)
        print('backpack after shift-drop:', await h.evaluate("() => window._client.inv.slots.back.items.map(i=>[i.id,i.n||1])"))
        # 4) creative: open, search, drag to map
        await h.click('#btnCreative'); await h.fill('#crSearch', 'crystal coin'); await h.wait_for_timeout(500)
        cell = await h.evaluate("() => { const r=document.querySelector('#crGrid .crcell').getBoundingClientRect(); return [r.x+18,r.y+18]; }")
        t = await scr(me[0]-1, me[1])
        await h.mouse.move(*cell); await h.mouse.down(); await h.mouse.move(*t, steps=10); await h.mouse.up(); await h.wait_for_timeout(400)
        print('created on map:', await h.evaluate(f"() => window._client.world.tile({me[0]-1},{me[1]}).map(i=>[i.id,i.n||1])"))
        await h.screenshot(path='/home/claude/shots/ui_creative.png')
        # 5) drag map item into creative = delete
        a = await scr(me[0]-1, me[1]); cw = await h.evaluate("() => { const r=document.getElementById('crGrid').getBoundingClientRect(); return [r.x+100,r.y+100]; }")
        await h.keyboard.down('Control'); await h.mouse.move(*a); await h.mouse.down(); await h.mouse.move(*cw, steps=10); await h.mouse.up(); await h.keyboard.up('Control'); await h.wait_for_timeout(400)
        print('after delete:', await h.evaluate(f"() => window._client.world.tile({me[0]-1},{me[1]}).map(i=>[i.id,i.n||1])"))
        await h.click('#crClose')
        # 6) lever right-click -> confirm
        lev = await h.evaluate("() => { for (const [k,t] of window._client.world.tiles) for (const i of t) if (i.tag && i.tag.lever && i.tag.lever.game==='ttt') { const [x,y]=k.split(',').map(Number); return [x,y]; } }")
        a = await scr(*lev); await h.mouse.click(*a, button='right'); await h.wait_for_timeout(300)
        print('confirm visible:', await h.evaluate("() => !document.getElementById('modal').classList.contains('hidden')"), await h.inner_text('#modalText'))
        await h.screenshot(path='/home/claude/shots/ui_confirm.png')
        await h.click('#modalOk'); await h.wait_for_timeout(400)
        print('pile restored:', await h.evaluate(f"() => window._client.world.tile({pile[0]},{pile[1]}).map(i=>[i.id,i.n||1])"))
        # 6b) shift-drag from a map pile = 1
        pile2 = await h.evaluate("() => { for (const [k,t] of window._client.world.tiles) for (const i of t) if (i.id===100032 && i.n===10) { const [x,y]=k.split(',').map(Number); return [x,y]; } }")
        a = await scr(*pile2); t = await scr(pile2[0], pile2[1]-1)
        await h.keyboard.down('Shift'); await h.mouse.move(*a); await h.mouse.down(); await h.mouse.move(*t, steps=8); await h.mouse.up(); await h.keyboard.up('Shift'); await h.wait_for_timeout(400)
        print('shift-drag pile:', await h.evaluate(f"() => window._client.world.tile({pile2[0]},{pile2[1]}).map(i=>[i.id,i.n||1])"), 'modal open:', await h.evaluate("() => !document.getElementById('modal').classList.contains('hidden')"))
        # 7) click to walk + keyboard walk timing
        t = await scr(me[0], me[1]+3); await h.mouse.click(*t); await h.wait_for_timeout(1500)
        print('walked to', await h.evaluate("() => [window._client.my.x, window._client.my.y]"), 'target', me[0], me[1]+3)
        print('errors', errs)
        await b.close()
asyncio.run(main())
