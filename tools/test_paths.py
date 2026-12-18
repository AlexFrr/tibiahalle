import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        h = await b.new_page(viewport={'width':1300,'height':800})
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=PATH&name=Alex&fresh=1'); await h.wait_for_timeout(6000)
        res = await h.evaluate("""async () => {
          const { findPath } = await import('./js/world.js');
          const H = window._host; const w = H.world; const out = {};
          for (const g of H.games) { if (!g.spawn) continue; const sp = H.freeSpot(g.spawn[0], g.spawn[1]);
            const p = findPath(w, H.spawn[0], H.spawn[1], sp[0], sp[1], -1, 60000); out[g.id] = [g.spawn, sp, p ? p.length : 'NO PATH', w.walkable(g.spawn[0], g.spawn[1])]; }
          return out; }""")
        for k,v in res.items(): print(k, v)
        await b.close()
asyncio.run(main())
