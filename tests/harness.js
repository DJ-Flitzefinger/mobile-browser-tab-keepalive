'use strict';
// Simulation harness: several "tabs", each running the userscript in its own
// vm context with a fake DOM, fake media elements, a shared virtual clock and
// a shared GM storage. Nothing here touches a real browser.
const vm = require('vm');

const BADGE_ID = 'mobile-browser-tab-keepalive-circle';
const LEGACY_BADGE_ID = 'miui-browser-tab-keepalive-circle';
const VIDEO_ID = 'mobile-browser-tab-keepalive-canvas-video';
const AUDIO_ID = 'mobile-browser-tab-keepalive-subsonic-audio';
const MASTER_KEY = 'mobile-browser-tab-keepalive-v1-master-state';
const SIGNAL_KEY = 'mobile-browser-tab-keepalive-v1-real-media-signal';
const BEAT_KEY = 'mobile-browser-tab-keepalive-v1-owner-beat';
const DUMMY_ATTR = 'data-mobile-keepalive-dummy';

class Scheduler {
  constructor(errors) {
    this.now = 1798000000000;
    this.timers = new Map();
    this.seq = 0;
    this.errors = errors;
  }
  set(fn, delay, interval, owner) {
    const id = ++this.seq;
    const ms = Math.max(0, Number(delay) || 0);
    this.timers.set(id, { id, at: this.now + ms, fn, interval: interval ? Math.max(1, ms) : 0, owner });
    return id;
  }
  clear(id) { this.timers.delete(id); }
  next(limit) {
    let best = null;
    for (const t of this.timers.values()) {
      if (t.at > limit) continue;
      if (!best || t.at < best.at || (t.at === best.at && t.id < best.id)) best = t;
    }
    return best;
  }
  async flush() {
    for (let i = 0; i < 3; i += 1) await new Promise((resolve) => setImmediate(resolve));
  }
  async advance(ms) {
    const target = this.now + ms;
    await this.flush();
    for (;;) {
      const t = this.next(target);
      if (!t) break;
      this.now = Math.max(this.now, t.at);
      if (t.interval) t.at = this.now + t.interval;
      else this.timers.delete(t.id);
      if (!t.owner || !t.owner.frozen) {
        try { t.fn(); } catch (error) { this.errors.push(error); }
      }
      await this.flush();
    }
    this.now = target;
    await this.flush();
  }
  liveTimers(owner) {
    let count = 0;
    for (const t of this.timers.values()) if (t.owner === owner) count += 1;
    return count;
  }
}

class Storage {
  constructor(sched) {
    this.sched = sched;
    this.map = new Map();
    this.tabs = new Set();
    this.writes = {};
    this.tabObjects = new Map();
  }
  write(tab, key, value) {
    const old = this.map.get(key);
    this.map.set(key, value);
    this.writes[key] = (this.writes[key] || 0) + 1;
    for (const other of this.tabs) {
      const callbacks = other.gmListeners[key];
      if (!callbacks || other.dropListeners) continue;
      for (const cb of callbacks) {
        this.sched.set(() => cb(key, old, value, other !== tab), 1, false, other);
      }
    }
  }
}

class FakeTarget {
  constructor() { this._listeners = {}; }
  addEventListener(type, fn, opts) {
    const capture = opts === true || !!(opts && opts.capture);
    (this._listeners[type] = this._listeners[type] || []).push({ fn, capture });
  }
  removeEventListener(type, fn, opts) {
    const capture = opts === true || !!(opts && opts.capture);
    const list = this._listeners[type] || [];
    const index = list.findIndex((l) => l.fn === fn && l.capture === capture);
    if (index >= 0) list.splice(index, 1);
  }
  listenerCount(type) { return (this._listeners[type] || []).length; }
}

class FakeElement extends FakeTarget {
  constructor(tab, tag) {
    super();
    this._tab = tab;
    this.tagName = String(tag).toUpperCase();
    this._attrs = new Map();
    this.children = [];
    this.parentNode = null;
    this.id = '';
    const props = {};
    this.style = { props, setProperty(name, value) { props[name] = value; } };
  }
  setAttribute(name, value) { this._attrs.set(name, String(value)); if (name === 'id') this.id = String(value); }
  getAttribute(name) { return this._attrs.has(name) ? this._attrs.get(name) : null; }
  removeAttribute(name) { this._attrs.delete(name); }
  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
    this.children.push(child);
    child.parentNode = this;
    return child;
  }
  removeChild(child) {
    const index = this.children.indexOf(child);
    if (index >= 0) this.children.splice(index, 1);
    child.parentNode = null;
    if (typeof child._detached === 'function') child._detached();
    return child;
  }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  get isConnected() {
    let node = this;
    while (node) {
      if (node === this._tab.document.documentElement) return true;
      node = node.parentNode;
    }
    return false;
  }
  querySelector(selector) {
    const tag = String(selector).toUpperCase();
    const stack = this.children.slice();
    while (stack.length) {
      const node = stack.shift();
      if (node.tagName === tag) return node;
      stack.push(...node.children);
    }
    return null;
  }
  setPointerCapture() {}
  releasePointerCapture() {}
}

function fire(tab, target, type, props) {
  const event = Object.assign({
    type, target, isTrusted: true, button: 0, pointerId: 1, isPrimary: true,
    clientX: 5, clientY: 5, key: '', repeat: false, persisted: false,
    _stop: false, _stopNow: false,
    preventDefault() {},
    stopPropagation() { this._stop = true; },
    stopImmediatePropagation() { this._stop = true; this._stopNow = true; }
  }, props || {});
  const run = (node, capture) => {
    const list = (node._listeners[type] || []).slice();
    for (const listener of list) {
      if (capture !== null && listener.capture !== capture) continue;
      try { listener.fn.call(node, event); } catch (error) { tab.env.errors.push(error); }
      if (event._stopNow) return;
    }
  };
  const win = tab.window;
  const doc = tab.document;
  if (target === win) { run(win, null); return event; }
  run(win, true);
  if (event._stop) return event;
  if (target === doc) { run(doc, null); return event; }
  run(doc, true);
  if (event._stop) return event;
  run(target, null);
  if (event.bubbles && !event._stop) {
    run(doc, false);
    if (!event._stop) run(win, false);
  }
  return event;
}

class FakeMedia extends FakeElement {
  constructor(tab, tag) {
    super(tab, tag);
    this.paused = true;
    this.ended = false;
    this.error = null;
    this.muted = false;
    this.volume = 1;
    this.loop = false;
    this.srcObject = null;
    this.src = '';
    this._time = 0;
    this._last = tab.sched.now;
    this._frozen = false;
    this._gen = 0;
  }
  get _isDummy() { return this.getAttribute(DUMMY_ATTR) !== null; }
  get _kind() { return this.tagName === 'AUDIO' ? 'audio' : 'video'; }
  _sync() {
    const now = this._tab.sched.now;
    const frozen = this._frozen || (this._isDummy && this._tab.freezeDummy[this._kind]);
    if (this._isDummy && this._kind === 'video' && this._tab.frameDrivenVideoTime) {
      // Chromium-like: the position of a stream follows the last frame.
      if (!this.paused && !frozen && this._tab.lastFrameAt !== null) {
        this._time = (this._tab.lastFrameAt - this._tab.startedAt) / 1000;
      }
      this._last = now;
      return;
    }
    if (!this.paused && !frozen) {
      this._time += (now - this._last) / 1000;
      if (this.loop) this._time %= 4;
    }
    this._last = now;
  }
  get currentTime() { this._sync(); return this._time; }
  play() {
    const tab = this._tab;
    if (this._isDummy) tab.playCalls[this._kind] += 1;
    const mode = tab.playMode(this);
    return new Promise((resolve, reject) => {
      if (mode === 'hang') return;
      if (mode === 'blocked') {
        tab.sched.set(() => reject(new DOMException('play() blocked by autoplay policy', 'NotAllowedError')), 1, false, tab);
        return;
      }
      if (mode === 'abort') {
        tab.sched.set(() => reject(new DOMException('play() was interrupted', 'AbortError')), 1, false, tab);
        return;
      }
      this._sync();
      this.paused = false;
      this._gen += 1;
      const gen = this._gen;
      tab.sched.set(() => {
        if (this.paused || gen !== this._gen) {
          reject(new DOMException('interrupted by pause()', 'AbortError'));
          return;
        }
        fire(tab, this, 'playing');
        resolve();
      }, 1, false, tab);
    });
  }
  pause() {
    if (this.paused) return;
    this._sync();
    this.paused = true;
    this._gen += 1;
    this._tab.sched.set(() => fire(this._tab, this, 'pause'), 1, false, this._tab);
  }
  // A pause that does not come from the script: OS audio focus, media
  // notification, another app.
  externalPause() { this.pause(); }
  load() {}
  _detached() {
    if (!this.paused) { this._sync(); this.paused = true; this._gen += 1; }
  }
  // Helpers for genuine page media.
  simPlay() { this._sync(); this.paused = false; fire(this._tab, this, 'playing'); }
  simPause() { this._sync(); this.paused = true; fire(this._tab, this, 'pause'); }
  setMuted(value) { this.muted = !!value; fire(this._tab, this, 'volumechange'); }
}

class FakeCanvas extends FakeElement {
  constructor(tab) { super(tab, 'canvas'); this.width = 0; this.height = 0; this._draws = 0; }
  getContext(type) {
    if (this._tab.breakCanvas) return null;
    const self = this;
    return { fillStyle: '', fillRect() { self._draws += 1; self._tab.lastFrameAt = self._tab.sched.now; } };
  }
  captureStream() {
    const tab = this._tab;
    const track = { readyState: 'live', stop() { this.readyState = 'ended'; } };
    const stream = { active: true, getVideoTracks: () => [track], getTracks: () => [track] };
    if (tab.engine === 'gecko') stream.requestFrame = () => { tab.requestFrames += 1; };
    else track.requestFrame = () => { tab.requestFrames += 1; };
    return stream;
  }
}

class FakeDocument extends FakeTarget {
  constructor(tab) {
    super();
    this._tab = tab;
    this.visibilityState = 'visible';
    this.documentElement = new FakeElement(tab, 'html');
    this.body = new FakeElement(tab, 'body');
  }
  _init() { this.documentElement.appendChild(this.body); }
  createElement(tag) {
    const name = String(tag).toLowerCase();
    this._tab.created[name] = (this._tab.created[name] || 0) + 1;
    if (name === 'video' || name === 'audio') return new FakeMedia(this._tab, name);
    if (name === 'canvas') return new FakeCanvas(this._tab);
    return new FakeElement(this._tab, name);
  }
  createElementNS(_ns, tag) { return new FakeElement(this._tab, tag); }
  _all() {
    const out = [];
    const stack = [this.documentElement];
    while (stack.length) {
      const node = stack.shift();
      out.push(node);
      stack.push(...node.children);
    }
    return out;
  }
  getElementById(id) { return this._all().find((node) => node.id === id) || null; }
  querySelectorAll() { return this._all().filter((node) => node.tagName === 'VIDEO' || node.tagName === 'AUDIO'); }
}

class Tab {
  constructor(env, source, opts) {
    opts = opts || {};
    this.env = env;
    this.sched = env.sched;
    this.storage = env.storage;
    this.source = source;
    this.browserTabId = opts.browserTabId || ++env.tabSeq;
    this.gm = opts.gm || 'full';              // full | none | noTab | noListener | modern
    this.getTabDelay = opts.getTabDelay || 1;
    this.engine = opts.engine || 'gecko';
    this.perfLag = opts.perfLag || 0;
    this.sticky = false;                      // document has user activation
    this.audioMode = 'ok';
    this.videoMode = 'ok';
    this.blockMutedVideo = !!opts.blockMutedVideo;
    this.breakCanvas = false;
    this.gmFail = !!opts.gmFail;
    this.frameDrivenVideoTime = !!opts.frameDrivenVideoTime;
    this.lastFrameAt = null;
    this.dropListeners = false;
    this.frozen = false;
    this.freezeDummy = { audio: false, video: false };
    this.playCalls = { audio: 0, video: 0 };
    this.created = {};
    this.requestFrames = 0;
    this.blobSizes = [];
    this.gmListeners = {};
    this.startedAt = this.sched.now;
    this.window = new FakeTarget();
    this.document = new FakeDocument(this);
    this.document._init();
    this.window.top = this.window;
    this.window.self = this.window;
    this.storage.tabs.add(this);
    this.contexts = [];
    this.inject(source);
    this.sched.set(() => fire(this, this.window, 'pageshow'), 30, false, this);
  }
  playMode(element) {
    if (element.tagName === 'AUDIO') {
      if (this.audioMode !== 'ok') return this.audioMode;
      if (!element.muted && element.volume > 0 && !this.sticky) return 'blocked';
      return 'ok';
    }
    if (this.videoMode !== 'ok') return this.videoMode;
    if (this.blockMutedVideo && !this.sticky) return 'blocked';
    return 'ok';
  }
  inject(source) {
    const tab = this;
    const sched = this.sched;
    const env = this.env;
    const storage = this.storage;
    class FakeDate extends Date { static now() { return sched.now + env.wallShift; } }
    const sandbox = {
      window: this.window,
      document: this.document,
      navigator: this.navigator || (this.navigator = { mediaSession: { metadata: null, playbackState: 'none' } }),
      location: { hostname: 'm.youtube.com' },
      performance: {
        now: () => sched.now - tab.startedAt - tab.perfLag,
        get timeOrigin() { return tab.startedAt; }
      },
      Date: FakeDate,
      setTimeout: (fn, ms) => sched.set(fn, ms, false, tab),
      clearTimeout: (id) => sched.clear(id),
      setInterval: (fn, ms) => sched.set(fn, ms, true, tab),
      clearInterval: (id) => sched.clear(id),
      crypto: { getRandomValues(array) { for (let i = 0; i < array.length; i += 1) array[i] = env.random32(); return array; } },
      MutationObserver: class { observe() {} disconnect() {} },
      URL: { createObjectURL: (blob) => { tab.blobSizes.push(blob.size); return 'blob:fake/' + tab.blobSizes.length; }, revokeObjectURL() {} },
      Blob: class { constructor(parts) { this.size = parts.reduce((sum, part) => sum + (part.byteLength || part.length || 0), 0); } },
      MediaMetadata: class { constructor(init) { Object.assign(this, init); } },
      DOMException,
      console: { warn() {}, log() {}, error() {} }
    };
    const fail = () => { if (tab.gmFail) throw new Error('storage unavailable'); };
    const getValue = (key, def) => { fail(); return storage.map.has(key) ? storage.map.get(key) : def; };
    const setValue = (key, value) => { fail(); storage.write(tab, key, value); };
    if (this.gm === 'modern') {
      sandbox.GM = {
        getValue: async (key, def) => getValue(key, def),
        setValue: async (key, value) => setValue(key, value)
      };
    } else if (this.gm !== 'none') {
      sandbox.GM_getValue = getValue;
      sandbox.GM_setValue = setValue;
      if (this.gm !== 'noListener') {
        sandbox.GM_addValueChangeListener = (key, cb) => { (tab.gmListeners[key] = tab.gmListeners[key] || []).push(cb); return 1; };
      }
      if (this.gm === 'full') {
        sandbox.GM_getTab = (cb) => {
          sched.set(() => cb(Object.assign({}, storage.tabObjects.get(tab.browserTabId) || {})), tab.getTabDelay, false, tab);
        };
        sandbox.GM_saveTab = (obj, cb) => {
          storage.tabObjects.set(tab.browserTabId, Object.assign({}, obj));
          sched.set(() => { if (cb) cb(); }, 1, false, tab);
        };
      }
    }
    const context = vm.createContext(sandbox);
    this.contexts.push(context);
    try {
      vm.runInContext(source, context, { filename: 'keepalive.user.js' });
    } catch (error) {
      env.errors.push(error);
    }
  }
  badge() { return this.document.getElementById(BADGE_ID); }
  badgeCount() { return this.document._all().filter((node) => node.id === BADGE_ID).length; }
  attr(name) { const b = this.badge(); return b ? b.getAttribute(name) : null; }
  label() { return this.attr('aria-label'); }
  dummy(kind) { return this.document.getElementById(kind === 'audio' ? AUDIO_ID : VIDEO_ID); }
  dummyPlaying(kind) { const el = this.dummy(kind); return !!(el && !el.paused && el.isConnected); }
  async tap(pointerType) {
    pointerType = pointerType || 'touch';
    const b = this.badge();
    if (pointerType === 'mouse') this.sticky = true;
    fire(this, b, 'pointerdown', { pointerType });
    await this.env.run(60);
    this.sticky = true;
    fire(this, b, 'pointerup', { pointerType });
    fire(this, b, 'click', { pointerType });
    await this.env.run(5);
  }
  pointerDown(pointerType) { fire(this, this.badge(), 'pointerdown', { pointerType: pointerType || 'touch' }); }
  pointerUp(pointerType) {
    this.sticky = true;
    fire(this, this.badge(), 'pointerup', { pointerType: pointerType || 'touch' });
    fire(this, this.badge(), 'click', { pointerType: pointerType || 'touch' });
  }
  async longPress(holdMs, pointerType) {
    pointerType = pointerType || 'touch';
    if (pointerType === 'mouse') this.sticky = true;
    this.pointerDown(pointerType);
    await this.env.run(holdMs || 800);
    this.pointerUp(pointerType);
    await this.env.run(5);
  }
  async keyTap(key) {
    this.sticky = true;
    fire(this, this.badge(), 'keydown', { key });
    await this.env.run(5);
  }
  async pageTap() {
    this.sticky = true;
    fire(this, this.document.body, 'pointerdown', { pointerType: 'touch', bubbles: true });
    fire(this, this.document.body, 'pointerup', { pointerType: 'touch', bubbles: true });
    fire(this, this.document.body, 'click', { pointerType: 'touch', bubbles: true });
    await this.env.run(5);
  }
  createReal(opts) {
    const el = new FakeMedia(this, (opts && opts.tag) || 'video');
    el.muted = !!(opts && opts.muted);
    this.document.body.appendChild(el);
    return el;
  }
  pagehide(persisted) { fire(this, this.window, 'pagehide', { persisted: !!persisted }); }
  pageshow() { fire(this, this.window, 'pageshow', { persisted: true }); }
  setVisibility(state) { this.document.visibilityState = state; fire(this, this.document, 'visibilitychange'); }
  kill() { this.frozen = true; this.storage.tabs.delete(this); }
  async reload(opts) {
    this.pagehide(false);
    await this.env.run(2);
    this.kill();
    return new Tab(this.env, this.source, Object.assign({ browserTabId: this.browserTabId, gm: this.gm, engine: this.engine }, opts || {}));
  }
}

class Env {
  constructor() {
    this.errors = [];
    this.sched = new Scheduler(this.errors);
    this.storage = new Storage(this.sched);
    this.tabSeq = 0;
    this.wallShift = 0;
    this.seed = 0x9e3779b9;
  }
  random32() {
    let x = this.seed;
    x ^= x << 13; x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5; x >>>= 0;
    this.seed = x;
    return x;
  }
  tab(source, opts) { return new Tab(this, source, opts); }
  run(ms) { return this.sched.advance(ms); }
  master() {
    const raw = this.storage.map.get(MASTER_KEY);
    if (!raw) return null;
    try { return typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (error) { return null; }
  }
  writes(key) { return this.storage.writes[key] || 0; }
}

module.exports = { Env, fire, BADGE_ID, LEGACY_BADGE_ID, DUMMY_ATTR, MASTER_KEY, SIGNAL_KEY, BEAT_KEY };
