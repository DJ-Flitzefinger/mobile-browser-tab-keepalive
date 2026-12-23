'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const source = readFileSync(path.join(__dirname, '..', 'mobile-browser-background-video.user.js'), 'utf8');

function load({ hostname = 'm.youtube.com', frame = false, locked = false, settings = {} } = {}) {
  class Document {}
  for (const key of ['hidden', 'webkitHidden', 'visibilityState', 'webkitVisibilityState']) {
    const value = /hidden/i.test(key) ? true : 'hidden';
    Object.defineProperty(Document.prototype, key, { value, configurable: !locked });
  }
  class MouseEvent {
    constructor(type, init) { this.type = type; Object.assign(this, init); }
  }
  const document = new Document();
  const events = [];
  const timers = [];
  const window = {
    dispatchEvent(event) { events.push(event); },
    setInterval(fn, ms) { timers.push({ kind: 'interval', fn, ms }); },
    setTimeout(fn, ms) { timers.push({ kind: 'timeout', fn, ms }); }
  };
  window.self = window;
  window.top = frame ? {} : window;
  let code = source;
  for (const [key, value] of Object.entries(settings)) {
    const pattern = new RegExp('^    ' + key + ': [^,]+,', 'm');
    assert.match(code, pattern);
    code = code.replace(pattern, '    ' + key + ': ' + String(value) + ',');
  }
  vm.runInNewContext(code, { document, Document, window, location: { hostname }, MouseEvent, PointerEvent: MouseEvent });
  return { document, window, events, timers };
}

test('every declared domain and wildcard matches the runtime list', () => {
  const matches = Array.from(source.matchAll(/^\/\/ @match\s+\*:\/\/([^/]+)\/\*$/gm), m => m[1]);
  const hosts = Array.from(source.match(/HOST_SUFFIXES: \[([\s\S]+?)\]/)[1].matchAll(/^\s*'([^']+)',/gm), m => m[1]);
  assert.ok(hosts.includes('youtube.com') && hosts.includes('vimeo.com'));
  assert.deepEqual(matches.sort(), hosts.flatMap(h => [h, '*.' + h]).sort());
  for (const hostname of matches) {
    assert.equal(load({ hostname: hostname.replace('*.', 'video.') }).document.hidden, false, hostname);
  }
});

test('a matching embedded player reports visibility without synthetic activity', () => {
  const { document, timers, events } = load({ frame: true, hostname: 'Player.Vimeo.com' });
  assert.equal(document.visibilityState, 'visible');
  assert.equal(document.webkitVisibilityState, 'visible');
  assert.equal(document.hidden, false);
  assert.equal(document.webkitHidden, false);
  assert.deepEqual([timers, events], [[], []]);
});

test('a similar hostname or a disabled frame stays untouched', () => {
  for (const options of [{ hostname: 'notyoutube.com' }, { hostname: 'youtube.com.example' },
    { frame: true, settings: { ALLOW_IFRAMES: false } }, { settings: { ENABLED: false } }]) {
    const { document, window, timers } = load(options);
    assert.equal(document.hidden, true);
    assert.equal(window.__BGVIDEO_ALWAYS_VISIBLE__, undefined);
    assert.equal(timers.length, 0);
  }
});

test('locked prototype properties fall back to the document instance', () => {
  const { document } = load({ locked: true });
  assert.equal(Object.getPrototypeOf(document).hidden, true);
  assert.equal(document.hidden, false);
  assert.equal(document.visibilityState, 'visible');
  assert.equal(document.webkitHidden, false);
  assert.equal(document.webkitVisibilityState, 'visible');
});

test('optional activity is independent of visibility and respects the minimum interval', () => {
  const { document, timers, events } = load({ settings: {
    SPOOF_VISIBILITY: false, SYNTHETIC_ACTIVITY: true, ACTIVITY_INTERVAL_MS: 1
  } });
  assert.equal(document.hidden, true);
  assert.deepEqual(timers.map(t => [t.kind, t.ms]), [['interval', 5000], ['timeout', 1500]]);
  timers[1].fn();
  assert.deepEqual(events.map(e => e.type), ['mousemove', 'pointermove']);
});
