# Ironvale saves

Save slots live in IndexedDB in the current browser profile on this particular site. Clearing site data, running low on disk space, using private browsing or changing site address can leave you without your slots. Keep a downloaded JSON backup before clearing storage, moving computers or switching browsers. Multiple tabs can overwrite each other. Play in one tab.

Ironvale reads imports locally. Loading restores the exact recorded simulation day. There is no catch-up based on wall time. Importing a file through `readFile` has no database side effects. A subsequent save is needed for a permanent slot. Save files contain your full company and world history as retained by the simulation. They are readable JSON, so share them only if you want others to see your game.

## Maintenance

* `web/storage.js` captures simulation state synchronously. It writes the current snapshot plus the latest readable previous copy in one IndexedDB read-write transaction. The save resolves only on commit. An abort keeps the old pair. A damaged latest copy falls back to a valid previous copy, marked `recovered` in the slot list. Losing both copies requires another slot or downloaded backup. Removing a slot deletes both copies.
* Database schema 1 uses store `slots` keyed by slot name. Backups use the same UTF-8 JSON envelope as each snapshot. The `ironvale/1` envelope stores milliseconds since the Unix epoch, the versioned simulation state and a 32-bit FNV-style checksum over JavaScript code units of `JSON.stringify([time, state])`. Reordering properties can invalidate the checksum. It catches accidental damage only.
* Both storage and imported files go through bounded JSON checks and simulation validation. Files above 8 MiB, nesting beyond 24 levels, malformed data and unsupported versions are rejected. The first deployed state was version 1. Version 2 retains the envelope and adds a management mandate and rolling financial snapshots. The reader verifies the checksum before upgrading in memory. A legacy game starts reporting from its saved day and all upgraded data must pass validation before use. Older game code cannot open a version 2 save. Before changing it, preserve a fixture from each supported version, validate the old format, migrate a copy, revalidate and test deterministic replay. Never modify the original backup during migration.
* Run `python test/storage.py` with Python Playwright and Chromium. It uses fresh browser contexts on loopback and covers reload with ongoing service, deterministic continuation, multiple slots, deletion, aborted transactions, damaged records, downloaded file import and rejected files.

## Offline access

Run `npm run build` and serve only `dist/` on HTTPS or loopback. The source folder intentionally omits registration. The build rejects unknown files or symlinks in either asset directory. Update the allowlist in `tools/build.js` when adding browser files. The generated worker caches the exact application files without credentials. Keep static paths, contents and MIME types intact. Client registration, cache names and file URLs support subdirectories. The worker uses integrity checks and installs an entire version together. It handles only the release files and the application root, with no arbitrary data cached. Browser saves remain in IndexedDB.

Keep the page online for its first visit so the cache can finish installing. Revisit the same address without query parameters. To activate an update, reconnect, load the site and then close all game tabs before reopening. Offline availability depends on service worker support and retained cache data. Use a separate port when switching from a built release to source development to avoid a stale service worker.

After building, `python test/offline.py` serves a temporary subdirectory, waits for service worker control, saves a world, switches headless Chromium offline, reloads, checks for the toolbar and advances the saved simulation.
