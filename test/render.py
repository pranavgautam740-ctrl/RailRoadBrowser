"""Measure full-game frame cadence. Run after npm run build."""
import shutil
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from time import monotonic
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1] / 'dist'
with ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=root)) as server, sync_playwright() as p:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    browser = p.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={'width':1440,'height':900},device_scale_factor=1)
    start=monotonic()
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.locator('[data-do="survey 0 1"]').click()
    print('Seconds to survey', round(monotonic()-start,2))
    for action in ['construct','order 0 1','purchase','speed 1']:
        page.locator(f'[data-do="{action}"]').first.click()
    print('Day before:',page.locator('#date').inner_text())
    print(page.evaluate("""() => new Promise(resolve=>{
      const times=[]
      function frame(now){
        times.push(now)
        if(now-times[0]<6000)return requestAnimationFrame(frame)
        const gaps=times.slice(1).map((n,i)=>n-times[i]).sort((a,b)=>a-b)
        resolve({fps:1000*gaps.length/(now-times[0]),p95_ms:gaps[Math.floor(.95*gaps.length)],
          jsHeapMB:performance.memory?.usedJSHeapSize/1e6})
      }
      requestAnimationFrame(frame)
    })"""))
    print('Day after:',page.locator('#date').inner_text())
    browser.close()
    server.shutdown()
