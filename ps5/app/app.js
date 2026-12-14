// Presentation only: runs through the standalone builder's awaited --js hook.
// Keep the actual console, payloads and exploit in this document.
//
// Solo & Nova modified build. Changes over itsPLK/ps5-webkit-autoloader v0.9.0:
// attempt counter with automatic retry (page reload, never a re-run of the
// exploit inside this document), a failure panel with next steps, a no-progress
// watchdog and a file self-check. No exploit, offset or memory code is touched.
(function () {
  'use strict';
  var output = document.getElementById('console');
  if (!output || document.getElementById('loader')) return;

  var MAX_ATTEMPTS = 3;
  var DELAY_KEY = 'sn_wkal_payload_delay';
  var MAX_DELAY = 10;
  var RETRY_DELAY = 8;
  var WATCHDOG_MS = 150000;
  var CHECK_SKIP_BYTES = 262144;

  function element(tag, id, parent, text) {
    var node = document.createElement(tag);
    if (id) node.id = id;
    if (text) node.textContent = text;
    parent.appendChild(node);
    return node;
  }

  var loader = element('main', 'loader', document.body);
  var wrapper = element('div', 'logWrapper', loader);
  wrapper.appendChild(output);
  var progress = element('div', 'progressContainer', loader);
  progress.setAttribute('role', 'progressbar');
  progress.setAttribute('aria-valuemin', '0');
  progress.setAttribute('aria-valuemax', '100');
  var bar = element('div', 'progressBar', progress);
  var label = element('div', 'progressLabel', progress);
  var config = window.WKAL_PAGE || {};
  var upstream = config.upstream || '0.9.0';
  var brand = config.brand || 'Solo & Nova';
  var versionText = config.version ? 'v' + config.version : '';
  if (config.version) {
    document.title = brand + ' WebKit Autoloader ' + versionText +
      ' (modified build of itsPLK v' + upstream + ')' +
      (config.buildTime ? ' (built ' + config.buildTime + ')' : '');
  }

  var footer = element('div', 'footer', document.body);
  element('div', 'buildInfo', footer, brand + ' WebKit Autoloader ' + versionText +
    ' - modified build of itsPLK ps5-webkit-autoloader v' + upstream +
    (config.buildTime ? ' (built ' + config.buildTime + ')' : ''));
  var source = element('div', 'sourceInfo', footer, 'Upstream project (GPL-3.0): ');
  var link = element('a', 'sourceLink', source, 'github.com/itsPLK/ps5-webkit-autoloader');
  link.href = 'https://github.com/itsPLK/ps5-webkit-autoloader';
  var notice = element('div', 'sourceInfo', footer, 'Licence and change list: ');
  var noticeLink = element('a', 'noticeLink', notice, 'NOTICE.md');
  noticeLink.href = 'https://github.com/novasolostore/novasolostore.github.io/blob/main/ps5/NOTICE.md';

  var delaySelect = document.getElementById('snDelay');
  var attemptChip = document.getElementById('snAttempt');
  var checkChip = document.getElementById('snCheck');
  var panel = document.getElementById('snPanel');
  var finished = false;
  var failed = false;
  var sent = false;
  var percent = 0;
  var lastActivity = Date.now();
  var watchdogShown = false;
  var retryTimer = null;
  var reloading = false;

  function readAttempt() {
    var stored = 0;
    var fromUrl = 0;
    try { stored = parseInt(window.sessionStorage.getItem('sn_wkal_attempt') || '0', 10) || 0; } catch (error) { }
    try {
      var found = /[?&]attempt=(\d+)/.exec(location.search || '');
      if (found) fromUrl = parseInt(found[1], 10) || 0;
    } catch (error) { }
    return Math.max(stored, fromUrl);
  }

  function writeAttempt(value) {
    try { window.sessionStorage.setItem('sn_wkal_attempt', String(value)); } catch (error) { }
  }

  function clearAttempt() {
    try { window.sessionStorage.removeItem('sn_wkal_attempt'); } catch (error) { }
  }

  // A stored counter at the limit means the last run gave up and the user opened
  // the page again by hand, which is a fresh start rather than attempt 4.
  var previous = readAttempt();
  var attempt = previous >= MAX_ATTEMPTS ? 1 : previous + 1;
  writeAttempt(attempt);

  function paintAttempt() {
    if (!attemptChip) return;
    attemptChip.textContent = 'Attempt ' + attempt + ' of ' + MAX_ATTEMPTS;
    attemptChip.className = 'chip' + (attempt > 1 ? ' chip-retry' : '');
  }
  paintAttempt();

  if (attempt > 1) {
    logLine('[i] Attempt ' + attempt + ' of ' + MAX_ATTEMPTS +
      ' - started automatically after the previous run did not finish', 'info');
  }

  function readDelay() {
    var stored = 0;
    try { stored = parseInt(window.localStorage.getItem(DELAY_KEY) || '0', 10); } catch (error) { }
    if (isNaN(stored) || stored < 0) stored = 0;
    return Math.min(stored, MAX_DELAY);
  }

  function writeDelay(value) {
    try { window.localStorage.setItem(DELAY_KEY, String(value)); } catch (error) { }
  }

  var payloadDelay = readDelay();
  var delayApplied = false;

  function paintDelay() {
    if (delaySelect) delaySelect.value = String(payloadDelay);
  }
  paintDelay();

  if (delaySelect) {
    delaySelect.addEventListener('change', function () {
      var next = parseInt(delaySelect.value, 10);
      if (isNaN(next) || next < 0) next = 0;
      payloadDelay = Math.min(next, MAX_DELAY);
      writeDelay(payloadDelay);
      paintDelay();
    });
  }

  function logLine(text, kind) {
    var line = document.createElement('div');
    line.className = 'log-line log-' + (kind || 'info');
    line.textContent = text;
    output.appendChild(line);
  }

  // The delay sits on the only page-level seam between the exploit stage and the
  // payload stage: the queue's request for the first payload. It waits, logs the
  // wait, then lets the original request through. No payload or exploit code is
  // touched, and the wait happens once per page load.
  function installPayloadDelay() {
    if (typeof window.fetch !== 'function' || window.fetch.__snDelayWrapped) return;
    var nativeFetch = window.fetch;
    var wrapped = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      var isPayloadStage = /(^|\/)payloads\/autoloader\.js(\?|$)/.test(url);
      if (!isPayloadStage || delayApplied || payloadDelay <= 0) {
        return nativeFetch.call(window, input, init);
      }
      delayApplied = true;
      logLine('[i] Waiting ' + payloadDelay + ' second' + (payloadDelay === 1 ? '' : 's') +
        ' before loading payloads (delay setting)', 'info');
      update(percent, 'Waiting ' + payloadDelay + 's before payloads...');
      return new Promise(function (resolve) {
        setTimeout(function () { resolve(nativeFetch.call(window, input, init)); }, payloadDelay * 1000);
      });
    };
    wrapped.__snDelayWrapped = true;
    window.fetch = wrapped;
  }
  installPayloadDelay();

  function setCheck(text, state) {
    if (!checkChip) return;
    checkChip.textContent = text;
    checkChip.className = 'chip' + (state ? ' chip-' + state : '');
  }

  function hidePanel() {
    if (!panel) return;
    panel.hidden = true;
    panel.textContent = '';
  }

  function showPanel(title, lines, actions, kind) {
    if (!panel) return;
    panel.textContent = '';
    panel.className = kind ? 'sn-panel-' + kind : '';
    element('h2', 'snPanelTitle', panel, title);
    for (var i = 0; i < lines.length; i++) element('p', null, panel, lines[i]);
    if (actions && actions.length) {
      var row = element('div', 'snActions', panel);
      for (var j = 0; j < actions.length; j++) {
        (function (action) {
          var button = element('button', null, row, action.label);
          button.type = 'button';
          button.className = 'snBtn' + (action.primary ? ' primary' : '');
          button.onclick = action.onclick;
        }(actions[j]));
      }
    }
    panel.hidden = false;
  }

  function retryNow() {
    // The countdown, the button and a second click can all land here. Only the
    // first one reloads, so a failed attempt never starts the exploit twice.
    if (reloading) return;
    reloading = true;
    if (retryTimer) { clearInterval(retryTimer); retryTimer = null; }
    hidePanel();
    // A reload starts a clean document, which is the only retry that cannot
    // leave half-initialised exploit state behind. The attempt counter survives
    // the reload in sessionStorage.
    location.reload();
  }

  function startOver() {
    if (reloading) return;
    reloading = true;
    clearAttempt();
    if (retryTimer) { clearInterval(retryTimer); retryTimer = null; }
    hidePanel();
    location.reload();
  }

  function stopRetry(reason) {
    if (retryTimer) { clearInterval(retryTimer); retryTimer = null; }
    showPanel('Autoloader stopped after ' + attempt + ' attempts', [
      'Last problem: ' + reason + '.',
      'Nothing on the console was changed by a failed attempt, so it is safe to try again.',
      '1. Close the browser and open the autoloader again from the homescreen.',
      '2. If you use a USB drive, check ps5_autoloader/autoload.txt - file names are case sensitive and must match exactly.',
      '3. If it keeps failing, run the installer once more from the PC setup page, then reboot the console.'
    ], [
      { label: 'Try again from attempt 1', primary: true, onclick: startOver },
      { label: 'Reload now', onclick: retryNow }
    ], 'warn');
  }

  function beginRetry(reason) {
    if (attempt >= MAX_ATTEMPTS) {
      stopRetry(reason);
      return;
    }
    var left = RETRY_DELAY;
    function paint() {
      showPanel('Attempt ' + attempt + ' of ' + MAX_ATTEMPTS + ' did not finish', [
        'Problem: ' + reason + '.',
        'Retrying automatically in ' + left + ' second' + (left === 1 ? '' : 's') + '.',
        'After ' + MAX_ATTEMPTS + ' failed attempts the page stops and shows what to do next.'
      ], [
        { label: 'Retry now', primary: true, onclick: retryNow },
        { label: 'Stop retrying', onclick: function () { stopRetry(reason); } }
      ], 'warn');
    }
    paint();
    retryTimer = setInterval(function () {
      left -= 1;
      if (left <= 0) {
        clearInterval(retryTimer);
        retryTimer = null;
        retryNow();
        return;
      }
      paint();
    }, 1000);
  }

  function fail(reason) {
    if (failed) return;
    failed = true;
    finished = true;
    update(percent, 'Autoload failed: ' + reason, 'error');
    beginRetry(reason);
  }

  function percentUpdate(next, message, state) {
    percent = Math.max(percent, next);
    bar.style.width = percent + '%';
    label.textContent = message;
    progress.setAttribute('aria-valuenow', String(percent));
    progress.setAttribute('aria-valuetext', message);
    progress.setAttribute('data-state', state || 'running');
  }
  var update = percentUpdate;

  update(0, 'Starting WebKit exploit...');

  function readLine(line) {
    lastActivity = Date.now();
    var text = line.textContent || '';
    var error = /(?:^|\s)log-(?:error|minus)(?:\s|$)/.test(line.className);
    var summary = /queue finished: \d+\/\d+ completed, (\d+) failed/.exec(text);
    if (summary) {
      finished = true;
      if (Number(summary[1]) !== 0) {
        fail('payload queue finished with ' + summary[1] + ' failed');
      } else {
        clearAttempt();
        update(100, sent ? 'Autoload finished.' : 'Payloads finished.', 'done');
      }
      return;
    }
    if (/queue stopped:/.test(text)) {
      finished = true;
      if (error) {
        fail('the payload queue stopped on an error');
      } else if (/ELF loader is already accepting connections/.test(text)) {
        clearAttempt();
        update(100, 'ELF loader already running. Nothing to do.', 'done');
      } else {
        clearAttempt();
        update(percent, 'Stopped. See the log above.', 'stopped');
      }
      return;
    }
    if (error) {
      update(percent, 'An error occurred. See the log above.', 'error');
      return;
    }
    if (finished) return;
    if (/Autoload: sent \d+ bytes/.test(text)) {
      sent = true;
      update(98, 'Finishing autoload...');
    } else if (/Staging and sending|Autoload: staging/i.test(text)) update(95, 'Loading autoload payload...');
    else if (/Wobkot Relapse completed|Created bin thread|kernel exploit complete, we are root/i.test(text)) update(90, 'ELF loader ready...');
    else if (/Achieved jailbreak|ps9_stage4.*PASS/i.test(text)) update(80, 'Privileges ready...');
    else if (/Achieved (?:unrestricted kernel RW|kernel ARW)|ps8_stage3.*PASS/i.test(text)) update(65, 'Kernel read/write ready...');
    else if (/Wobkot Relapse|===RELAPSE===|kernel exploit starting/i.test(text)) update(40, 'Starting kernel exploit...');
    else if (/Wobkot userland ready|Achieved ROP/i.test(text)) update(30, 'WebKit ready...');
    else if (/Achieved ARW/i.test(text)) update(20, 'Preparing WebKit...');
    else if (/Starting Wobkot userland/i.test(text)) update(10, 'Starting WebKit exploit...');
    else {
      var stage = /\bSTAGE\s*([0-5])\b/i.exec(text);
      if (stage) update(40 + Number(stage[1]) * 10, 'Running kernel exploit...');
    }
  }

  // Self-check: confirm the files this page needs are present and the size the
  // build recorded. Large payload binaries are skipped here (they are checked by
  // the installer) so the check cannot compete with the exploit for memory.
  function selfCheck() {
    var manifestUrl = './integrity.json';
    fetch(manifestUrl, { cache: 'no-store' })
      .then(function (response) {
        if (!response.ok) throw new Error('manifest ' + response.status);
        return response.json();
      })
      .then(function (manifest) {
        var files = manifest && manifest.files ? manifest.files : {};
        var names = Object.keys(files).filter(function (name) {
          return files[name] && files[name].size <= CHECK_SKIP_BYTES && name !== 'integrity.json';
        });
        var bad = [];
        var done = 0;
        function next(index) {
          if (index >= names.length) {
            if (bad.length) {
              setCheck(bad.length + ' file' + (bad.length === 1 ? '' : 's') + ' bad', 'bad');
              for (var i = 0; i < bad.length; i++) {
                var line = element('div', 'snCheckLine', output, 'Self-check: ' + bad[i] + ' is missing or the wrong size. Re-install the page.');
                line.className = 'log-line log-error';
              }
              if (!failed && !finished) {
                update(percent, 'File check failed. Re-install the page.', 'error');
              }
            } else {
              setCheck('Files ' + names.length + '/' + names.length + ' OK', 'ok');
            }
            return;
          }
          done += 1;
          fetch('./' + names[index], { cache: 'no-store' })
            .then(function (response) {
              if (!response.ok) {
                bad.push(names[index]);
                return null;
              }
              return response.arrayBuffer();
            })
            .then(function (buffer) {
              if (buffer && files[names[index]].size && buffer.byteLength !== files[names[index]].size) bad.push(names[index]);
            })
            .catch(function () { bad.push(names[index]); })
            .then(function () { next(index + 1); });
        }
        next(0);
      })
      .catch(function () {
        // ELF builds carry the native file registry instead of integrity.json.
        setCheck('File check unavailable', 'wait');
      });
  }

  // No-progress watchdog: informs, never reloads on its own.
  setInterval(function () {
    if (finished || failed || watchdogShown) return;
    if (Date.now() - lastActivity < WATCHDOG_MS) return;
    watchdogShown = true;
    showPanel('No new output for a while', [
      'The exploit has not printed anything new for over two minutes.',
      'Some consoles are slow at this step, so waiting is safe.',
      'If you want to start over, the attempt counter stays at ' + attempt + ' of ' + MAX_ATTEMPTS + '.'
    ], [
      { label: 'Keep waiting', primary: true, onclick: function () { hidePanel(); } },
      { label: 'Retry now', onclick: retryNow }
    ]);
  }, 5000);

  // Observe the native log instead of replacing writeLog or the module APIs.
  // Process only changed lines, including in-place stage updates.
  var observer = new MutationObserver(function (records) {
    var changed = [];
    function remember(node) {
      if (node.nodeType !== 1) node = node.parentNode;
      while (node && node.parentNode !== output) node = node.parentNode;
      if (node && changed.indexOf(node) < 0) changed.push(node);
    }
    records.forEach(function (record) {
      if (record.target === output) {
        for (var i = 0; i < record.addedNodes.length; i++) remember(record.addedNodes[i]);
      } else remember(record.target);
    });
    changed.forEach(readLine);
    while (output.children.length > 80) output.removeChild(output.firstElementChild);
    wrapper.scrollTop = wrapper.scrollHeight;
  });
  observer.observe(output, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });

  selfCheck();
}());
