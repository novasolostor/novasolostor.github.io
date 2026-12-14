#!/usr/bin/env node
/*
 * Browser verification for the staged autoloader page.
 *
 * Serves the repository root, opens the app with a PS5 user agent and asserts
 * the things that must stay true after every rebuild: no failed requests, no
 * page errors, the file self-check passes, the delay control exists, the exploit
 * auto-starts, and a failed run reloads into attempt 2.
 *
 * Usage: node verify-app.js --root . --version 1.0.0-solonova-0.9.0
 * Needs puppeteer-core and a Chrome binary (CHROME_PATH, or google-chrome).
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const ROOT = path.resolve(arg('root', '.'));
const VERSION = arg('version', '');
const PORT = Number(arg('port', '8123'));
const PS5 = 'Mozilla/5.0 (PlayStation 5/9.60) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.py': 'text/plain', '.md': 'text/plain',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.elf': 'application/octet-stream', '.bin': 'application/octet-stream' };

function serve() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    let file = path.join(ROOT, url);
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!file.startsWith(ROOT) || !fs.existsSync(file)) {
      res.writeHead(404); res.end('not found'); return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => server.listen(PORT, '127.0.0.1', () => resolve(server)));
}

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  for (const candidate of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    try { return execSync('command -v ' + candidate, { shell: '/bin/bash' }).toString().trim(); } catch (e) { }
  }
  return '/usr/bin/google-chrome';
}

function fail(message) {
  console.log('FAIL: ' + message);
  process.exitCode = 1;
  return false;
}

async function main() {
  const puppeteer = require('puppeteer-core');
  const server = await serve();
  const base = 'http://127.0.0.1:' + PORT;
  const browser = await puppeteer.launch({ executablePath: chromePath(), headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'] });

  try {
    const page = await browser.newPage();
    await page.setUserAgent(PS5);
    await page.setViewport({ width: 1280, height: 720 });
    const bad = [], errors = [];
    page.on('requestfailed', r => bad.push('request failed: ' + r.url()));
    page.on('response', r => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
    page.on('pageerror', e => errors.push('page error: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('console error: ' + m.text().slice(0, 160)); });

    await page.goto(base + '/ps5/app/', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await new Promise(r => setTimeout(r, 7000));

    const state = await page.evaluate(() => {
      const text = id => (document.getElementById(id) || {}).textContent || '';
      const log = [...document.querySelectorAll('#console .log-line')].map(n => n.textContent.trim());
      return {
        title: document.title,
        attempt: text('snAttempt'),
        check: text('snCheck'),
        delayOptions: document.querySelectorAll('#snDelay option').length,
        delayValue: (document.getElementById('snDelay') || {}).value,
        wobkotStarts: log.filter(l => /Starting Wobkot userland/.test(l)).length,
        firstLine: log[0] || ''
      };
    });

    let ok = true;
    if (bad.length) ok = fail('app page has failed requests: ' + [...new Set(bad)].join(', '));
    if (errors.length) ok = fail('app page has errors: ' + [...new Set(errors)].join(' | '));
    if (VERSION && !state.title.includes(VERSION)) ok = fail('app title does not name version ' + VERSION + ': ' + state.title);
    if (!/^Attempt 1 of 3$/.test(state.attempt)) ok = fail('attempt chip is "' + state.attempt + '"');
    if (!/^Files \d+\/\d+ OK$/.test(state.check)) ok = fail('file self-check did not pass: "' + state.check + '"');
    if (state.delayOptions !== 11) ok = fail('delay control has ' + state.delayOptions + ' options, expected 11');
    if (state.wobkotStarts !== 1) ok = fail('exploit started ' + state.wobkotStarts + ' times on load, expected 1');
    if (!ok) return;

    // A failed run must show the panel, reload by itself, and come back as attempt 2.
    await page.evaluate(() => {
      const line = document.createElement('div');
      line.className = 'log-line log-error';
      line.textContent = 'queue stopped: verification harness';
      document.getElementById('console').appendChild(line);
    });
    await new Promise(r => setTimeout(r, 1200));
    const panel = await page.evaluate(() => {
      const p = document.getElementById('snPanel');
      return p && !p.hidden ? p.textContent : '';
    });
    if (!/did not finish/.test(panel)) { fail('failure panel did not appear: "' + panel.slice(0, 80) + '"'); return; }
    await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => { });
    await new Promise(r => setTimeout(r, 3000));
    const after = await page.evaluate(() => ({
      attempt: (document.getElementById('snAttempt') || {}).textContent || '',
      first: ((document.querySelector('#console .log-line') || {}).textContent || '')
    }));
    if (!/^Attempt 2 of 3$/.test(after.attempt)) { fail('attempt counter after reload is "' + after.attempt + '"'); return; }
    if (!/started automatically/.test(after.first)) { fail('reload did not explain itself: "' + after.first.slice(0, 80) + '"'); return; }

    // Landing page: reachable, no broken assets, keeps its Start button.
    const landing = await browser.newPage();
    await landing.setUserAgent(PS5);
    const landBad = [], landErrors = [];
    landing.on('requestfailed', r => landBad.push('request failed: ' + r.url()));
    landing.on('response', r => { if (r.status() >= 400) landBad.push(r.status() + ' ' + r.url()); });
    landing.on('pageerror', e => landErrors.push(e.message));
    await landing.goto(base + '/ps5/index.html', { waitUntil: 'networkidle2', timeout: 45000 });
    const land = await landing.evaluate(() => ({
      title: document.title,
      start: (document.getElementById('startBtn') || {}).getAttribute ? document.getElementById('startBtn').getAttribute('href') : null,
      fwNote: (document.getElementById('fwNote') || {}).textContent || ''
    }));
    if (landBad.length) { fail('landing page has failed requests: ' + [...new Set(landBad)].join(', ')); return; }
    if (landErrors.length) { fail('landing page has errors: ' + [...new Set(landErrors)].join(' | ')); return; }
    if (land.start !== 'app/index.html') { fail('landing Start button points at ' + land.start); return; }
    if (!/9\.60/.test(land.fwNote)) { fail('landing page did not detect the console firmware: ' + land.fwNote); return; }

    console.log('PASS: app and landing page verified (' + state.check + ', delay control, auto-start, retry, no failed requests)');
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch(e => { console.log('FAIL: harness error: ' + e.message); process.exitCode = 1; });
