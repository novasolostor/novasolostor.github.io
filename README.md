# PS4 Exploit Host
Firmwares: `5.05` `6.72` `7.XX` `8.XX` `9.XX` `10.XX` `11.XX` `12.XX` `13.XX` `14.00` `14.02`

## Steps:

- In the console browser go to: https://novasolostore.github.io/
- Select the firmware of your console.
- Immediately all content will be installed in the offline cache, once finished exit the browser and turn off the Internet.
- Then go back to Access Browser and Enjoy.

## PS5

`ps5/` is a separate PS5 section: a modified build of
[itsPLK/ps5-webkit-autoloader](https://github.com/itsPLK/ps5-webkit-autoloader)
v0.9.0 for firmware 3.00 to 13.60, branded Solo & Nova, with automatic retry,
failure reporting and file self-checks. GPL-3.0: see `ps5/LICENSE` and
`ps5/NOTICE.md`.

The PS4 firmware hosts in this repository are unchanged.

To rebuild the installer ELF with the Solo & Nova name and icon, run the
**Build Solo & Nova WebKit Autoloader** workflow in the Actions tab.
