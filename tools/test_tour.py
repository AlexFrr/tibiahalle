import asyncio
from playwright.async_api import async_playwright
from PIL import Image
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        h = await b.new_page(viewport={'width':1366,'height':820})
        await h.goto('http://localhost:8765/index.html?auto=host&net=bc&code=TOUR&name=Alex&fresh=1'); await h.wait_for_timeout(6000)
        ims=[]
        for g in ['ludo','schach','reversi','muehle','4gewinnt','uno','fussball','memory','mines','dame','gomoku','bomber']:
            await h.evaluate("m => window._client.send(m)", {'r':'say','text':'/goto '+g}); await h.wait_for_timeout(900)
            await h.screenshot(path='/tmp/t.png'); ims.append(Image.open('/tmp/t.png').crop((160,20,1000,636)).resize((420,308)))
        W=Image.new('RGB',(1260,1232))
        for i,im in enumerate(ims): W.paste(im,((i%3)*420,(i//3)*308))
        W.save('/home/claude/shots/tour.png')
        await b.close()
asyncio.run(main())
