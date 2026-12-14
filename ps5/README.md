# Solo & Nova WebKit Autoloader (PS5)

A modified build of [itsPLK/ps5-webkit-autoloader](https://github.com/itsPLK/ps5-webkit-autoloader)
v0.9.0, branded for Solo & Nova, with retry, failure reporting and file
self-checks. PS5 firmware 3.00 to 13.60. GPL-3.0, see [LICENSE](LICENSE) and
[NOTICE.md](NOTICE.md).

This is a **new PS5 section**. Nothing in the PS4 trees (`505/`, `672/`,
`672goldhen/`, `900goldhen/`, `900v3/`, `g2all/`, `restore/`) was touched.

## What is in here

| Path | What it is |
| --- | --- |
| `index.html` | The page customers see: firmware check, Start button, install steps. |
| `app/` | The autoloader page itself (Wobkot + Relapse + elfldr + unified autoloader), served from this site. `app/integrity.json` is the file list the self-check uses. |
| `download/` | The PC setup host (`solo-nova-webkit-autoloader-host_*.py`), a single Python file with the page and the installer ELF embedded. |
| `upstream-overlay/` | The changed source files, at upstream paths. Applying this to upstream v0.9.0 reproduces the build. |
| `upstream-overlay.patch` | The same changes as a patch, for review. |
| `LICENSE`, `NOTICE.md` | GPL-3.0 text, credits and the exact change list. |

## Deploy

It is a static folder. Commit `ps5/` as it is and GitHub Pages serves it at
`https://novasolostore.github.io/ps5/`. No build step is needed for the site
part.

## Two ways customers use it

1. **From the site (online).** Open `ps5/`, press Start. The page runs the
   WebKit exploit chain in the console browser and loads payloads from USB or
   `/data/ps5_autoloader`. Nothing is installed.
2. **Installed on the homescreen (offline, recommended).** Run the PC host from
   `download/` on a computer on the same network, point the console DNS at it,
   open Settings -> User's Guide. The installer caches the page on the console,
   creates the homescreen app and verifies every cached file before doing it.
   After one reboot the app works with no PC and no internet.

## Auto-start: the installed app and the site page behave differently on purpose

* **Installed app (homescreen):** runs the exploit by itself the moment it opens.
  That is upstream behaviour, not something added here: the page's module script
  (`src/site.js`, last statement) calls `run()` at load time, and `run()` goes
  straight into `window.wobkot.initialize()` and then the payload queue. There is
  no start button, no click handler and no prompt anywhere on that path; the
  pointer page (`/app/index.html`) only checks the cache marker and navigates.
* **Website page (`ps5/index.html`):** keeps an explicit Start button. That is a
  choice, not a wait - someone on a PC, or deciding which console and firmware
  they have, should not have a kernel exploit start because a page loaded.

A retry is a single reload of the same page: a `reloading` flag makes sure the
countdown, the Retry button and a second click cannot reload twice, and the
attempt counter lives in sessionStorage, so the next load really is attempt 2 and
not attempt 1 again. If the previous run already got as far as starting elfldr,
the new load detects it and stops with "ELF loader already running" instead of
running the chain again.

## Rebuilding the page

```sh
git clone --branch v0.9.0 https://github.com/itsPLK/ps5-webkit-autoloader.git
cd ps5-webkit-autoloader
git submodule update --init --recursive
cp -a /path/to/ps5/upstream-overlay/. .
make page BUILD_VERSION=1.0.0-solonova-0.9.0 \
  BUILD_TITLE="Solo & Nova WebKit Autoloader v1.0.0-solonova-0.9.0 (modified build of itsPLK v0.9.0)"
cp -a build/autoloader/. /path/to/ps5/app/
```

`make page` needs python3 and network access on first run (it downloads the
pinned elfldr and unified-autoloader releases and verifies their digests). It
does **not** need the PS5 SDK.

## Rebuilding the installer ELF and the PC host

The homescreen app - its name, its icon and the page cached inside it - lives in
`installer.elf`, which must be compiled with the PS5 payload SDK
(`prospero-clang`). That is why the console app still says "WebKit Autoloader"
until this build runs.

**GitHub Actions (one click):**

1. Push this repository (or a fork) to GitHub.
2. Open the **Actions** tab, pick **Build Solo & Nova WebKit Autoloader**, press
   **Run workflow**. Leave the version input as it is.
3. When it finishes, open the run and download the artifact
   `solo-nova-webkit-artifacts`. It contains:
   * `webkit-autoloader-installer_v1.0.0-solonova-0.9.0.elf` - the installer
     with the Solo & Nova name, icon and page inside it.
   * `webkit-autoloader-host_v1.0.0-solonova-0.9.0.py` - the PC host with the
     same build embedded.
4. Replace `ps5/download/` with the new `.py`, and keep the `.elf` next to it
   (or link it on the page) for consoles that are already jailbroken.

The workflow uses upstream's own Docker SDK recipe, so it builds exactly what
upstream builds, with this overlay applied. It does not touch any PS4 file.

**Locally**, with Docker installed:

```sh
BUILD_TYPE=stable CUSTOM_VERSION=solonova-0.9.0 ./build_release.sh
```

## What was verified, and what only a console can confirm

Verified here, in a real browser (Chrome, PS5 user agent), against the built
tree:

* every page loads with zero failed requests and zero JavaScript errors;
* the firmware gate accepts 3.00-13.60 and refuses anything else with a message;
* the file self-check reports `Files 61/61 OK` on the page and `63 of 63` in the
  installer, and a deliberately truncated file makes it fail and block the
  install;
* a simulated exploit failure shows the attempt panel, reloads, and the counter
  goes 1 -> 2 -> 3 and then stops with the next-steps screen;
* the no-progress watchdog appears when the log goes quiet.

Only a console can confirm: that the WebKit chain lands on a given firmware,
that AppCache installs and survives a reboot, and that the homescreen app name
and icon appear as expected after the Actions build.
