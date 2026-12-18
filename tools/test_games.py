import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width':1280,'height':800})
        h = await ctx.new_page(); errs=[]
        h.on('pageerror', lambda e: errs.append(str(e)))
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=T3&name=Alex'); await h.wait_for_timeout(5000)
        send = lambda js: h.evaluate('m => window._client.send(m)', js)
        find = lambda cond: h.evaluate('(c) => { const out=[]; for (const [k,t] of window._client.world.tiles) for (const i of t) if (eval(c)) out.push([k,i.u,i.id,i.n||1]); return out; }', cond)
        ids = json.load(open('/home/claude/tibiahalle/app/assets/ids.json'))
        # Mühle: drag one pearl from pile onto board
        await send({'r':'say','text':'/goto muehle'}); await h.wait_for_timeout(600)
        pl = await find(f"i.id===100041"); print('pearls', pl)
        k,u,_,_ = pl[0]; x,y = map(int,k.split(','))
        await send({'r':'mv','u':u,'fx':x,'fy':y,'x':33104,'y':32843}); await h.wait_for_timeout(300)
        await send({'r':'mv','u':u,'fx':x,'fy':y,'x':33107,'y':32843}); await h.wait_for_timeout(300)
        print('pearls after', await find(f"i.id===100041"))
        await h.screenshot(path='/home/claude/g_muehle.png')
        # Vier gewinnt gravity
        await send({'r':'say','text':'/goto 4gewinnt'}); await h.wait_for_timeout(600)
        rb = await find(f"i.id===100021 && i.n===21"); k,u,_,_ = rb[0]; x,y = map(int,k.split(','))
        for col in (33105,33105,33106):
            await send({'r':'mv','u':u,'fx':x,'fy':y,'x':col,'y':32857}); await h.wait_for_timeout(250)
        print('c4 rubies', [r for r in await find(f"i.id===100021") if r[3]==1])
        await h.screenshot(path='/home/claude/g_c4.png')
        await send({'r':'say','text':'/goto ttt'}); await h.wait_for_timeout(600); await h.screenshot(path='/home/claude/g_ttt.png')
        # Reversi flip
        await send({'r':'say','text':'/goto reversi'}); await h.wait_for_timeout(600)
        rv = await find(f"(i.id==={ids['reversi_a']}||i.id==={ids['reversi_b']}) && window._client.world.tile(33119,32845).includes(i)")
        print('rev', rv)
        if rv: await send({'r':'use','u':rv[0][1],'x':33119,'y':32845}); await h.wait_for_timeout(300)
        print('rev after', await find(f"window._client.world.tile(33119,32845).includes(i)"))
        await h.screenshot(path='/home/claude/g_rev.png')
        # Football: walk into ball
        await send({'r':'say','text':'/goto fussball'}); await h.wait_for_timeout(600)
        me = await h.evaluate('() => { const c = window._client.my; return [c.x,c.y]; }'); print('me at', me)
        ball = await find("i.tag && i.tag.ball"); print('ball', ball)
        await h.screenshot(path='/home/claude/g_foot.png')
        # path to just south of ball then step north
        bx,by = map(int, ball[0][0].split(','))
        await h.evaluate(f'() => window._client.walkTo({bx},{by+1})'); await h.wait_for_timeout(2500)
        await h.keyboard.down('ArrowUp'); await h.wait_for_timeout(300); await h.keyboard.up('ArrowUp'); await h.wait_for_timeout(1500)
        print('ball after', await find("i.tag && i.tag.ball"))
        await h.screenshot(path='/home/claude/g_foot2.png')
        # lever reset muehle
        lv = await find("i.tag && i.tag.lever && i.tag.lever.game==='muehle'"); k,u,_,_=lv[0]; x,y=map(int,k.split(','))
        await send({'r':'say','text':'/goto muehle'}); await h.wait_for_timeout(500)
        await send({'r':'use','u':u,'x':x,'y':y}); await h.wait_for_timeout(500)
        print('pearls after reset', await find(f"i.id===100041"))
        await send({'r':'say','text':'/reset alle'}); await h.wait_for_timeout(500)
        print('errs', errs)
        await b.close()
asyncio.run(main())
