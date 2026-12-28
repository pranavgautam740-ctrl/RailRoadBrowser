"""Run python test/game.py after npm run build, or pass a public game HTTPS URL."""
import re
import traceback
import shutil
import sys
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def play(address):
    with sync_playwright() as runner:
        browser = runner.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
        page = browser.new_page(viewport={"width": 1366, "height": 768})
        page.set_default_timeout(10000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
        page.on("dialog", lambda dialog: dialog.accept())
        response = page.goto(address)
        assert response.ok, response.status
        assert page.title().startswith("Ironvale")
        page.on("requestfailed", lambda req: print("Request failure:", urlsplit(req.url).path,req.failure))
        assert page.evaluate("""() => new Promise(resolve=>{
          if(navigator.serviceWorker.controller)return resolve(true);
          navigator.serviceWorker.addEventListener('controllerchange',()=>resolve(true),{once:true});
          setTimeout(()=>resolve(false),20000)
        })"""), ("Offline cache failed to install",errors)
        panel = page.locator("aside")
        original_region = page.locator("#region").inner_text()

        def click(*actions):
            for action in actions:
                page.locator(f'[data-do="{action}"]:visible').last.click()

        def cash():
            amount = page.locator("#stats .stat").first.inner_text().split("$")[-1]
            return int(amount.replace(",", ""))

        click("survey 0 1", "construct")
        expect(panel).to_contain_text("Single")
        balance = cash()
        assert 0 < balance < 400000
        click("survey 0 1")
        page.check("#double")
        click("construct")
        expect(panel).to_contain_text("Double")
        assert cash() < balance

        # Regression: retiring a train must close its live report before the next tick.
        click("order 0 1", "purchase", "fleet", "train 2")
        panel.locator("summary").click()
        click("retire")
        expect(panel.locator("h1")).to_have_text("Fleet")
        expect(panel.locator('[data-do^="train "]')).to_have_count(0)
        click("order")
        expect(panel).to_contain_text("Dispatcher’s pick")
        click("purchase", "fleet", "train 3")
        balance = cash()
        click("speed 4")
        expect(panel.locator("#live")).to_contain_text(
            re.compile(r"Revenue\s*\$[1-9]"), timeout=20000
        )
        click("toggle")
        assert cash() > balance
        click("finance")
        panel.locator("summary").click()
        expect(panel).to_contain_text("Cash change")
        before = cash()
        click("loan 50000")
        assert cash() == before + 50000
        click("towns", "town 0", "industry buy")
        expect(panel).to_contain_text("Ironvale Rail")
        assert cash() < before + 50000
        saved = (cash(), page.locator("#date").inner_text())
        click("saves", "save 1")
        expect(page.locator("#toast")).to_contain_text("Saved")

        click("menu", "new")
        page.select_option("#regionChoice", "Deccan")
        click("start")
        expect(page.locator("#region")).to_contain_text("Deccan")
        page.reload()
        expect(page.locator("#region")).to_contain_text("Deccan")
        click("saves", "load 1")
        expect(page.locator("#toast")).to_contain_text("Restored")
        expect(page.locator("#region")).to_have_text(original_region)
        assert saved == (cash(), page.locator("#date").inner_text())
        click("towns", "town 0")
        expect(panel).to_contain_text("Ironvale Rail")
        click("fleet", "train 3")
        expect(panel.locator("#live")).to_contain_text(re.compile(r"Revenue\s*\$[1-9]"))
        click("speed 4")
        expect(page.locator("#date")).to_contain_text(re.compile("Mar|Apr"),timeout=15000)
        click("firms")
        expect(panel.locator(".card").nth(1)).to_contain_text(
            re.compile(r"Trains [1-9]"), timeout=5000
        )
        assert page.evaluate("Boolean(navigator.serviceWorker.controller)")
        page.context.set_offline(True)
        assert page.reload().from_service_worker
        expect(page.locator("nav")).to_contain_text("Trains")
        click("saves", "load 1")
        expect(page.locator("#toast")).to_contain_text("Restored")
        assert saved == (cash(), page.locator("#date").inner_text())
        click("menu","settings")
        page.check("#executive")
        page.fill("#limit","50000")
        page.select_option("#focus","Freight")
        click("apply","menu","settings")
        expect(page.locator("#limit")).to_have_value("50000")
        expect(page.locator("#focus")).to_have_value("Freight")
        assert not errors, errors
        browser.close()
        print("Passed construction, upgrade, retirement, earnings, loan, industry, new world and reload")


if __name__ == "__main__":
    if len(sys.argv) == 2:
        url = urlsplit(sys.argv[1])
        if url.scheme != "https" or not url.hostname or url.username or url.password:
            raise SystemExit("Provide a public HTTPS game address without credentials")
        try:
            play(sys.argv[1])
        except Exception as error:
            frames = traceback.extract_tb(error.__traceback__)
            location = next(f for f in reversed(frames) if f.filename == __file__)
            detail = " ".join(str(error).split())[:650].replace("%","%25")
            print(f"::error file=test/game.py,line={location.lineno}::{type(error).__name__} {location.line} {detail}")
            raise
    elif len(sys.argv) == 1:
        root = Path(__file__).resolve().parents[1] / "dist"
        if not (root / "index.html").is_file():
            raise SystemExit("Run npm run build first")
        handler = partial(SimpleHTTPRequestHandler, directory=root)
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            try:
                play(f"http://127.0.0.1:{server.server_port}/")
            finally:
                server.shutdown()
    else:
        raise SystemExit(__doc__)
