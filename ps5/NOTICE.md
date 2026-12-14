# NOTICE - Solo & Nova WebKit Autoloader

This folder contains a **modified version** of
[itsPLK/ps5-webkit-autoloader](https://github.com/itsPLK/ps5-webkit-autoloader),
based on **v0.9.0** (commit `97710d0`, 2026-12-07).

The upstream project is licensed under the **GNU General Public License v3.0**.
The full licence text is in [LICENSE](LICENSE). This modified version stays under
GPL-3.0. It is distributed in the hope that it will be useful, but WITHOUT ANY
WARRANTY, without even the implied warranty of MERCHANTABILITY or FITNESS FOR A
PARTICULAR PURPOSE.

## Upstream authors and bundled third-party work

Every credit below belongs to its author and is kept as upstream publishes it.
Nothing here was written by Solo & Nova.

* **[itsPLK](https://github.com/itsPLK)** - ps5-webkit-autoloader: installer,
  PC setup host, page frontend, `autoloader.js` / `autoload.js` payloads,
  [ps5-unified-autoloader](https://github.com/itsPLK/ps5-unified-autoloader)
  and [Payload Manager](https://github.com/itsPLK/ps5-payload-manager),
  [ps5-elfldr](https://github.com/itsPLK/ps5-elfldr),
  [ps5-webkit-remote-loader](https://github.com/itsPLK/ps5-webkit-remote-loader).
* **[ufm42](https://github.com/ufm42)** - [Wobkot](https://github.com/ufm42/wobkot),
  the userland, ROP and kernel exploit base (`vendor/wobkot`, GPL-3.0).
* **[soniciso1](https://github.com/soniciso1)**, **[ntfargo](https://github.com/ntfargo)**
  and contributors - [Relapse](https://github.com/soniciso1/relapse).
* **[john-tornblom](https://github.com/john-tornblom)** -
  [ps5-payload-sdk](https://github.com/ps5-payload-dev/sdk) and
  [elfldr](https://github.com/ps5-payload-dev/elfldr).
* The `kexp` binary bundled by ps5-webkit-remote-loader keeps its own authorship.
* Everyone else contributing to the PS5 homebrew scene.

## What was modified (v1.0.0-solonova-0.9.0)

Branding and page behaviour only. No exploit code, kernel offset, memory patch
or payload binary was changed, added or removed.

1. `frontend/autoloader/index.html` - Solo & Nova title, brand header with status
   chips (attempt counter, file check, firmware), inline favicon. The Wobkot
   bootstrap and script order are untouched.
2. `frontend/autoloader/app.js` - added: attempt counter (3 attempts) with
   automatic retry, failure panel with next steps, no-progress watchdog, file
   self-check against `integrity.json`, Solo & Nova footer with the upstream
   credit and licence link. Retry is a **page reload**, never a second run of the
   exploit inside the same document.
3. `frontend/autoloader/style.css` - store palette (green `#96eb5a` on near
   black) and styles for the header, chips, panel and buttons. The log panel
   layout is unchanged. Every failure colour that upstream rendered red
   (`#f87171`, `#b91c1c`, `#ef4444`, `#dc2626`, `#7f1d1d`, `#ff8a80`, `#f00`) is
   now amber `#ffc247` / `#8a6d1f`. No red is used anywhere in this section.
4. `frontend/installer-page/index.html` - brand text and palette, plus a file
   self-check that runs after the offline cache is ready and before the
   homescreen shortcut is created. A failed check blocks the install and names
   the bad files.
5. `frontend/pointer/index.html` - brand text, clearer unsupported-firmware and
   incomplete-cache messages.
6. `include/installer_config.h`, `include/wkali.h`, `assets/param.json.template`,
   `src/main.c` - app name `Solo & Nova WebKit`, version base `1.0.0`, home-screen
   title and installer log line. These take effect only in an installer ELF
   built from this tree.
7. `assets/icon.svg` - placeholder Solo & Nova mark in the store palette.
   Replace this file with the real logo and rebuild to change the console icon.
8. `tools/build_modular_page.py` - writes `integrity.json` (path, size, SHA-256
   of every staged file) used by both self-checks.
9. `Makefile` - `HOST_NAME` variable for the PC host banner.
10. `tools/test_installer.js`, `tools/test_selection_flow.js` - updated for the
    new verification step, plus a test that a truncated file blocks the install.
11. `frontend/installer-page/logo.svg` - copy of the brand mark for the installer
    page. In a real build this file is generated from `assets/icon.svg`.

The version string `1.0.0-solonova-0.9.0` means: this fork's release 1.0.0,
based on upstream 0.9.0. The upstream version stays visible in the page title,
the footer and this file.

## Where the source is

The changes are published as an overlay in `ps5/upstream-overlay/` (same paths
as upstream) plus `ps5/upstream-overlay.patch`. Applying the overlay to a
checkout of upstream v0.9.0 reproduces the build exactly, as GPL-3.0 requires.
