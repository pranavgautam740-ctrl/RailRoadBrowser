"""After npm run build, run python test/offline.py with Playwright and Chromium."""
import shutil
import tempfile
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright


def check_offline(address):
    with sync_playwright() as runner:
        browser = runner.chromium.launch(executable_path=shutil.which("chromium"))
        context = browser.new_context()
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(address)
        page.evaluate("""() => new Promise((resolve, reject) => {
            const workers = navigator.serviceWorker;
            if (workers.controller) return resolve();
            workers.addEventListener('controllerchange', () => resolve(), {once:true});
            setTimeout(() => reject(Error('Offline installation timed out')), 15000);
        })""")
        page.evaluate("""async () => {
            const {save} = await import('./storage.js');
            const {newGame} = await import('./sim.js');
            await save('1', newGame({seed: 12345}));
        }""")
        context.set_offline(True)
        response = page.reload()
        assert response.from_service_worker
        page.wait_for_selector("nav button", timeout=5000)
        assert page.evaluate("""async () => {
            const {load} = await import('./storage.js');
            const {step, validate} = await import('./sim.js');
            const state = await load('1');
            step(state);
            validate(state);
            return state.seed === 12345 && state.day === 1;
        }""")
        assert not errors, errors
        browser.close()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as root:
        shutil.copytree(Path(__file__).resolve().parents[1] / "dist", Path(root) / "game")
        handler = partial(SimpleHTTPRequestHandler, directory=root)
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            try:
                check_offline(f"http://127.0.0.1:{server.server_port}/game/")
                print("Passed offline subdirectory reload and saved simulation step")
            finally:
                server.shutdown()
