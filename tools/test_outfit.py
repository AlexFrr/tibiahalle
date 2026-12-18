import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width':900,'height':400})
        await pg.goto('http://localhost:8765/index.html')
        await pg.wait_for_timeout(5000)
        await pg.evaluate('''async () => {
          const m = await import('./js/tibia.js');
          const dat = m.parseDat(await m.loadBinary('data/Tibia.dat')); const spr = new m.SprFile(await m.loadBinary('data/Tibia.spr'));
          const th = new m.Things(dat, spr);
          const cv = document.createElement('canvas'); cv.width=900; cv.height=400; cv.style='position:fixed;left:0;top:0;z-index:99;background:#476'; document.body.appendChild(cv);
          const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled=false;
          const o = {type:128, head:78, body:69, legs:58, feet:76, addons:0};
          for (let d=0; d<4; d++) { const c = th.outfitCanvas(o, d, false, 0); ctx.drawImage(c, d*140, 0, 128,128); }
          for (let f=0; f<8; f++) { const c = th.outfitCanvas(o, 2, true, f); ctx.drawImage(c, f*110, 150, 96,96); }
          // raw base sprites of group0 dir south
          const g = dat.outfit.get(128).groups[0];
          for (let i=0;i<16;i++){ const s=spr.canvas(g.spr[i]); if(s) ctx.drawImage(s, i*52, 300, 48,48); }
        }''')
        await pg.screenshot(path='/home/claude/outfit_test.png')
        await b.close()
asyncio.run(main())
