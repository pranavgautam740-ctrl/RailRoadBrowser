"""Run python test/storage.py with Playwright and system Chromium available."""
import shutil
import threading
import unittest
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright


class StorageTest(unittest.TestCase):
    def setUp(self):
        handler = partial(SimpleHTTPRequestHandler, directory=Path(__file__).resolve().parents[1] / "web")
        server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        self.addCleanup(server.server_close)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.shutdown)
        runner = sync_playwright().start()
        self.addCleanup(runner.stop)
        browser = runner.chromium.launch(executable_path=shutil.which("chromium"))
        self.addCleanup(browser.close)
        self.context = browser.new_context()
        self.url = f"http://127.0.0.1:{server.server_port}/"
        self.start_page()

    def start_page(self):
        self.page = self.context.new_page()
        self.page.goto(self.url + "storage.js")
        self.page.evaluate("""async () => {
            window.store = await import('./storage.js');
            window.sim = await import('./sim.js');
            window.fails = async action => {
              try { await action(); } catch { return true; }
              return false;
            };
        }""")

    def test_roundtrip_and_resume(self):
        original = self.page.evaluate("""async () => {
            const legacy = await new Promise((resolve, reject) => {
                const open = indexedDB.open('ironvale', 1);
                open.onupgradeneeded = () => open.result.createObjectStore('slots', {keyPath: 'slot'});
                open.onsuccess = () => resolve(open.result);
                open.onerror = () => reject(open.error);
            });
            const old = sim.newGame();
            sim.command(old, {type: 'build', a: 0, b: 1});
            const time = 0;
            let hash = 2166136261;
            const payload = JSON.stringify([time, old]);
            for (let i=0; i<payload.length; i++)
                hash = Math.imul(hash ^ payload.charCodeAt(i), 16777619);
            const current = JSON.stringify({format: 'ironvale/1', time, hash: hash >>> 0, state: old});
            await new Promise((resolve, reject) => {
                const tx = legacy.transaction('slots', 'readwrite');
                tx.objectStore('slots').put({slot: 'auto', current});
                tx.oncomplete = resolve;
                tx.onabort = () => reject(tx.error);
            });
            const file = new File([current], 'legacy.json');
            if (JSON.stringify(await store.readFile(file)) !== JSON.stringify(old))
                throw Error('Legacy backup changed during import');
            const s = sim.newGame({ region: 'Alder Valley', capital: 900000 });
            sim.command(s, {type: 'build', a: 0, b: 1});
            sim.command(s, {type: 'train', a: 0, b: 1});
            sim.command(s, {type: 'industry', op: 'buy', town: 0});
            for (let i=0; i<180; i++) sim.step(s);
            const result = JSON.stringify(s);
            const pending = store.save('1', s);
            sim.step(s);
            await pending;
            await store.save('auto', s);
            const untouched = await new Promise((resolve, reject) => {
                const request = legacy.transaction('slots').objectStore('slots').get('auto');
                request.onsuccess = () => resolve(request.result.current);
                request.onerror = () => reject(request.error);
            });
            legacy.close();
            if (untouched !== current) throw Error('Original autosave was modified');
            return result;
        }""")
        self.page.close()
        self.start_page()
        self.assertEqual(original, self.page.evaluate("async () => JSON.stringify(await store.load('1'))"))
        self.assertTrue(self.page.evaluate("""async () => {
            const s = await store.load('1');
            sim.step(s);
            return JSON.stringify(s) === JSON.stringify(await store.load('auto'));
        }"""))
        self.assertTrue(self.page.evaluate("""async () => {
            await store.remove('1');
            const slots = await store.list();
            return slots.length === 1 && slots[0].slot === 'auto' && slots[0].day === 181 &&
                   await fails(() => store.load('1'));
        }"""))

    def test_interrupted_write_and_corruption(self):
        self.assertTrue(self.page.evaluate("""async () => {
            const s = sim.newGame();
            await store.save('1', s);
            sim.step(s);
            const put = IDBObjectStore.prototype.put;
            IDBObjectStore.prototype.put = function(...args) {
              const req = put.apply(this, args);
              this.transaction.abort();
              return req;
            };
            const aborted = await fails(() => store.save('1', s));
            IDBObjectStore.prototype.put = put;
            if (!aborted || (await store.load('1')).day !== 0) return false;
            await store.save('1', s);
            if ((await store.load('1')).day !== 1) return false;

            function damage(both) {
              return new Promise((resolve,reject) => {
                const db = indexedDB.open('ironvale-redesign');
                db.onsuccess = () => {
                  const tx = db.result.transaction('slots', 'readwrite');
                  tx.oncomplete = resolve;
                  tx.onabort = reject;
                  const slots = tx.objectStore('slots');
                  const req = slots.get('1');
                  req.onsuccess = () => {
                    const record = req.result;
                    record.current = 'truncated';
                    if (both) record.backup = null;
                    slots.put(record);
                  };
                  db.result.close();
                };
              });
            }
            await damage(false);
            if (!(await store.list())[0].recovered || (await store.load('1')).day !== 0) return false;
            await store.save('1', s);
            await damage(false);
            if ((await store.load('1')).day !== 0) return false;
            await damage(true);
            return (await store.list())[0].corrupt && await fails(() => store.load('1'));
        }"""))

    def test_portable_backup(self):
        with self.page.expect_download() as pending:
            self.page.evaluate("store.download(sim.newGame())")
        backup = pending.value.path().read_text(encoding="utf-8")
        self.assertTrue(self.page.evaluate("""async text => {
            const file = data => new File([data], 'backup.json');
            const state = await store.readFile(file(text));
            if (JSON.stringify(state) !== JSON.stringify(sim.newGame())) return false;
            const invalid = JSON.parse(text);
            invalid.state.companies[0].cash += 1;
            const bad = ['{', '{}', JSON.stringify(invalid), new Uint8Array([0xff]),
                         new Uint8Array(8*1024*1024+1),
                         text.replace('"state":{', '"state":{"__proto__":{},'),
                         text.replace('ironvale/1', 'ironvale/2')];
            for (const data of bad) {
              if (!await fails(() => store.readFile(file(data)))) return false;
            }
            const forged = JSON.parse(text);
            forged.state.companies = [];
            const payload = JSON.stringify([forged.time, forged.state]);
            let hash = 2166136261;
            for (let i=0; i<payload.length; i++) hash = Math.imul(hash ^ payload.charCodeAt(i), 16777619);
            forged.hash = hash >>> 0;
            if (!await fails(() => store.readFile(file(JSON.stringify(forged))))) return false;
            state.companies = [];
            return await fails(() => store.save('bad', state)) && !(await store.list()).length;
        }""", backup))


if __name__ == "__main__":
    unittest.main()
