# Applying this overlay

These files sit at the same paths as upstream
[itsPLK/ps5-webkit-autoloader](https://github.com/itsPLK/ps5-webkit-autoloader)
v0.9.0 (commit `97710d0`).

```sh
git clone --branch v0.9.0 https://github.com/itsPLK/ps5-webkit-autoloader.git
cd ps5-webkit-autoloader
git submodule update --init --recursive
cp -a /path/to/ps5/upstream-overlay/. .
# page only (no PS5 SDK needed):
make page BUILD_VERSION=1.0.0-solonova-0.9.0 \
  BUILD_TITLE="Solo & Nova WebKit Autoloader v1.0.0-solonova-0.9.0 (modified build of itsPLK v0.9.0)"
# installer ELF + PC host (needs Docker, uses upstream's own SDK recipe):
BUILD_TYPE=stable CUSTOM_VERSION=solonova-0.9.0 ./build_release.sh
```

`upstream-overlay.patch` in the parent folder is the same change as a diff.
Files changed: Makefile, assets/icon.svg, assets/param.json.template,
frontend/autoloader/{app.js,index.html,style.css},
frontend/installer-page/index.html, frontend/pointer/index.html,
include/installer_config.h, include/wkali.h, src/main.c,
tools/build_modular_page.py. No exploit, offset or payload file is touched.
