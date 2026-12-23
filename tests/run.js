'use strict';
// Scenario tests for mobile-browser-tab-keepalive.user.js.
// Usage: node tests/run.js [--verbose] [filter]
// The userscript runs inside the simulation from harness.js: several tabs,
// a fake DOM, fake media elements, a virtual clock and shared userscript
// storage. No browser is involved.
const fs = require('fs');
const path = require('path');
const { Env, LEGACY_BADGE_ID, DUMMY_ATTR, MASTER_KEY, SIGNAL_KEY, BEAT_KEY } = require('./harness.js');

const SCRIPT = fs.readFileSync(path.join(__dirname, '..', 'mobile-browser-tab-keepalive.user.js'), 'utf8');
const args = process.argv.slice(2);
const verbose = args.includes('--verbose');
const only = args.find((arg) => !arg.startsWith('--')) || '';

function replaceAll(source, from, to) {
  if (!source.includes(from)) throw new Error('patch anchor missing: ' + from);
  return source.split(from).join(to);
}

const rows = [];
let failures = 0;

// fn builds a situation and returns what it observed. expect judges that
// result. A scenario also fails when the script threw or rejected on the way.
async function scenario(name, fn, expect) {
  if (only && !name.includes(only)) return;
  const env = new Env();
  process.removeAllListeners('unhandledRejection');
  process.on('unhandledRejection', (error) => env.errors.push(error));
  let result;
  try {
    result = await fn(env, SCRIPT);
  } catch (error) {
    result = { exception: String(error && error.stack || error) };
  }
  await env.run(1);
  const errors = env.errors.map((e) => String(e && e.stack || e));
  let ok = false;
  try { ok = !!expect(result) && errors.length === 0; } catch (error) { ok = false; }
  if (!ok) failures += 1;
  rows.push({ name, ok, result, errors });
}

async function startProfile1(env, source, opts) {
  const t = env.tab(source, opts);
  await env.run(200);
  await t.tap();
  await env.run(1000);
  return t;
}

async function startProfile2(env, source, opts) {
  const t = env.tab(source, opts);
  await env.run(200);
  await t.longPress(800);
  await env.run(1000);
  return t;
}

(async () => {
  await scenario('basic: short tap starts profile 1 and publishes ownership', async (env, source) => {
    const t = await startProfile1(env, source);
    const m = env.master();
    return { enabled: t.attr('data-ffka-enabled'), video: t.dummyPlaying('video'), audio: !!t.dummy('audio'), stored: !!(m && m.enabled) };
  }, (r) => r.enabled === 'true' && r.video && !r.audio && r.stored);

  await scenario('basic: long press starts profile 2 on a fresh page (touch)', async (env, source) => {
    const t = await startProfile2(env, source);
    return { profile: t.attr('data-ffka-profile'), audio: t.dummyPlaying('audio'), video: t.dummyPlaying('video'), health: t.attr('data-ffka-health') };
  }, (r) => r.profile === '2' && r.audio && r.video && r.health === 'ok');

  await scenario('basic: handover between two tabs and switching off', async (env, source) => {
    const a = await startProfile1(env, source);
    const b = env.tab(source);
    await env.run(300);
    await b.tap();
    await env.run(1500);
    const afterHandover = { a: a.attr('data-ffka-enabled'), b: b.attr('data-ffka-enabled'), aVideo: !!a.dummy('video'), bVideo: b.dummyPlaying('video') };
    await b.tap();
    await env.run(1500);
    const m = env.master();
    return { afterHandover, off: { a: a.attr('data-ffka-enabled'), b: b.attr('data-ffka-enabled'), stored: !!(m && m.enabled), leftovers: !!b.dummy('video') || !!b.dummy('audio') } };
  }, (r) => r.afterHandover.a === 'false' && r.afterHandover.b === 'true' && !r.afterHandover.aVideo && r.afterHandover.bVideo &&
    r.off.a === 'false' && r.off.b === 'false' && !r.off.stored && !r.off.leftovers);

  await scenario('basic: back/forward cache suspends and resumes', async (env, source) => {
    const t = await startProfile1(env, source);
    t.pagehide(true);
    await env.run(1000);
    const hidden = { enabled: t.attr('data-ffka-enabled'), video: !!t.dummy('video') };
    t.pageshow();
    await env.run(1500);
    return { hidden, shown: { enabled: t.attr('data-ffka-enabled'), video: t.dummyPlaying('video') } };
  }, (r) => r.hidden.enabled === 'false' && !r.hidden.video && r.shown.enabled === 'true' && r.shown.video);

  await scenario('basic: real media in another tab pauses the tone, then it comes back', async (env, source) => {
    const a = await startProfile2(env, source);
    const b = env.tab(source);
    await env.run(300);
    const real = b.createReal({ muted: false });
    real.simPlay();
    await env.run(60000);
    const during = a.attr('data-ffka-audio');
    real.simPause();
    await env.run(7000);
    return { during, after: a.attr('data-ffka-audio'), playing: a.dummyPlaying('audio') };
  }, (r) => r.during === 'yielded' && r.after === 'playing' && r.playing);

  await scenario('basic: owner with real media hands over, new owner yields too', async (env, source) => {
    const a = await startProfile2(env, source);
    const real = a.createReal({ muted: false });
    real.simPlay();
    await env.run(30000);
    const b = env.tab(source);
    await env.run(300);
    await b.longPress(800);
    await env.run(3000);
    return { b: b.attr('data-ffka-audio'), bEnabled: b.attr('data-ffka-enabled'), a: a.attr('data-ffka-enabled') };
  }, (r) => r.b === 'yielded' && r.bEnabled === 'true' && r.a === 'false');

  await scenario('storage fails on commit: KeepAlive keeps running locally and recovers', async (env, source) => {
    const t = env.tab(source);
    await env.run(200);
    t.gmFail = true;
    await t.tap();
    await env.run(1000);
    const during = { enabled: t.attr('data-ffka-enabled'), video: t.dummyPlaying('video'), coord: t.attr('data-ffka-coordination') };
    await env.run(20000);
    const stillFailing = { enabled: t.attr('data-ffka-enabled'), video: t.dummyPlaying('video') };
    t.gmFail = false;
    await env.run(70000);
    const m = env.master();
    return { during, stillFailing, after: { enabled: t.attr('data-ffka-enabled'), video: t.dummyPlaying('video'), coord: t.attr('data-ffka-coordination'), stored: !!(m && m.enabled) } };
  }, (r) => r.during.enabled === 'true' && r.during.video && r.during.coord === 'local' && r.stillFailing.video &&
    r.after.enabled === 'true' && r.after.video && r.after.coord === 'shared' && r.after.stored);

  await scenario('storage fails: off and on again still work', async (env, source) => {
    const t = env.tab(source);
    await env.run(200);
    t.gmFail = true;
    await t.tap();
    await env.run(1500);
    const on1 = t.dummyPlaying('video');
    await t.tap();
    await env.run(1500);
    const off = t.attr('data-ffka-enabled');
    await t.tap();
    await env.run(1500);
    return { on1, off, on2: t.dummyPlaying('video') };
  }, (r) => r.on1 && r.off === 'false' && r.on2);

  await scenario('no GM API at all: single-tab operation still works', async (env, source) => {
    const t = env.tab(source, { gm: 'none' });
    await env.run(200);
    await t.tap();
    await env.run(1500);
    return { enabled: t.attr('data-ffka-enabled'), video: t.dummyPlaying('video') };
  }, (r) => r.enabled === 'true' && r.video);

  await scenario('manager without change listeners: handover works via polling', async (env, source) => {
    const a = env.tab(source, { gm: 'noListener' });
    await env.run(200);
    await a.tap();
    await env.run(1500);
    const b = env.tab(source, { gm: 'noListener' });
    await env.run(300);
    await b.tap();
    await env.run(8000);
    return { a: a.attr('data-ffka-enabled'), aVideo: !!a.dummy('video'), b: b.attr('data-ffka-enabled'), bVideo: b.dummyPlaying('video') };
  }, (r) => r.a === 'false' && !r.aVideo && r.b === 'true' && r.bVideo);

  await scenario('manager with GM.* promises only: start and publish', async (env, source) => {
    const t = env.tab(source, { gm: 'modern' });
    await env.run(200);
    await t.tap();
    await env.run(1500);
    const m = env.master();
    return { enabled: t.attr('data-ffka-enabled'), video: t.dummyPlaying('video'), stored: !!(m && m.enabled) };
  }, (r) => r.enabled === 'true' && r.video && r.stored);

  await scenario('muted page video does not pause the tone; unmuting does', async (env, source) => {
    const t = await startProfile2(env, source);
    const real = t.createReal({ muted: true });
    real.simPlay();
    await env.run(500);
    const muted = t.attr('data-ffka-audio');
    real.setMuted(false);
    await env.run(500);
    const unmuted = t.attr('data-ffka-audio');
    real.setMuted(true);
    await env.run(7000);
    const mutedAgain = t.attr('data-ffka-audio');
    return { muted, unmuted, mutedAgain };
  }, (r) => r.muted === 'playing' && r.unmuted === 'yielded' && r.mutedAgain === 'playing');

  await scenario('Firefox: requestFrame() on the stream is used', async (env, source) => {
    const t = await startProfile1(env, source, { engine: 'gecko' });
    await env.run(21000);
    return { frames: t.requestFrames };
  }, (r) => r.frames >= 4);

  await scenario('Chrome: requestFrame() on the track still works', async (env, source) => {
    const t = await startProfile1(env, source, { engine: 'blink' });
    await env.run(21000);
    return { frames: t.requestFrames };
  }, (r) => r.frames >= 4);

  await scenario('persistent failure: retries back off', async (env, source) => {
    const t = await startProfile2(env, source);
    t.audioMode = 'abort';
    t.dummy('audio').externalPause();
    const before = t.playCalls.audio;
    await env.run(120000);
    const attempts = t.playCalls.audio - before;
    t.audioMode = 'ok';
    await env.run(35000);
    return { attempts, recovered: t.dummyPlaying('audio'), video: t.dummyPlaying('video') };
  }, (r) => r.attempts >= 5 && r.attempts <= 12 && r.recovered && r.video);

  await scenario('one-off pause from outside: tone is back within two seconds', async (env, source) => {
    const t = await startProfile2(env, source);
    t.dummy('audio').externalPause();
    await env.run(2000);
    return { audio: t.dummyPlaying('audio'), state: t.attr('data-ffka-audio') };
  }, (r) => r.audio && r.state === 'playing');

  await scenario('silently stalled video is rebuilt', async (env, source) => {
    const t = await startProfile1(env, source);
    await env.run(20000);
    const first = t.dummy('video');
    first._frozen = true;
    await env.run(40000);
    const second = t.dummy('video');
    return { rebuilt: second !== first, playing: t.dummyPlaying('video'), created: t.created.video, rebuilds: t.attr('data-ffka-rebuilds') };
  }, (r) => r.rebuilt && r.playing && r.created === 2);

  await scenario('position never advances again: rebuilds stay bounded', async (env, source) => {
    const t = await startProfile1(env, source);
    await env.run(20000);
    t.freezeDummy.video = true;
    await env.run(900000);
    return { created: t.created.video, playing: t.dummyPlaying('video'), enabled: t.attr('data-ffka-enabled') };
  }, (r) => r.created <= 3 && r.playing && r.enabled === 'true');

  await scenario('healthy streams are never rebuilt (30 min, both profiles)', async (env, source) => {
    const t = await startProfile2(env, source);
    await env.run(1800000);
    return { video: t.created.video, audio: t.created.audio, playing: t.dummyPlaying('audio') && t.dummyPlaying('video'), health: t.attr('data-ffka-health') };
  }, (r) => r.video === 1 && r.audio === 1 && r.playing && r.health === 'ok');

  await scenario('tone blocked after reload starts on the next touch of the page', async (env, source) => {
    const t = await startProfile2(env, source);
    const t2 = await t.reload();
    await env.run(1500);
    const before = { audio: t2.dummyPlaying('audio'), video: t2.dummyPlaying('video'), state: t2.attr('data-ffka-audio'), armed: t2.window.listenerCount('pointerup') };
    await t2.pageTap();
    await env.run(1000);
    return { before, after: { audio: t2.dummyPlaying('audio'), state: t2.attr('data-ffka-audio'), armed: t2.window.listenerCount('pointerup') } };
  }, (r) => !r.before.audio && r.before.video && r.before.state === 'blocked' && r.before.armed === 1 &&
    r.after.audio && r.after.state === 'playing' && r.after.armed === 0);

  await scenario('finger lifted exactly when the long press fires', async (env, source) => {
    const t = env.tab(source);
    await env.run(200);
    t.pointerDown('touch');
    await env.run(550);
    t.pointerUp('touch');
    await env.run(1500);
    return { profile: t.attr('data-ffka-profile'), audio: t.dummyPlaying('audio'), state: t.attr('data-ffka-audio') };
  }, (r) => r.profile === '2' && r.audio && r.state === 'playing');

  await scenario('owner tab with its own video: storage writes for media signals', async (env, source) => {
    const t = await startProfile1(env, source);
    const real = t.createReal({ muted: false });
    real.simPlay();
    await env.run(1000);
    const before = env.writes(SIGNAL_KEY);
    await env.run(120000);
    return { writes: env.writes(SIGNAL_KEY) - before };
  }, (r) => r.writes <= 1);

  await scenario('tap with stale knowledge and a clock that lags is not dropped', async (env, source) => {
    // B opens first and stops receiving change events (stale knowledge).
    const b = env.tab(source, { perfLag: 3600000 });
    await env.run(5200);
    b.dropListeners = true;
    const a = env.tab(source);
    await env.run(200);
    await a.tap();
    await env.run(600);
    // The wall clock is corrected backwards by one hour before B's tap.
    env.wallShift = -3600000;
    await b.tap();
    await env.run(2500);
    const m = env.master();
    return { b: b.attr('data-ffka-enabled'), bVideo: b.dummyPlaying('video'), a: a.attr('data-ffka-enabled'), storedEnabled: !!(m && m.enabled) };
  }, (r) => r.b === 'true' && r.bVideo && r.a === 'false' && r.storedEnabled);

  await scenario('temporary tab ID: ownership is released when the page goes away', async (env, source) => {
    const t = await startProfile1(env, source, { gm: 'noTab' });
    const before = !!(env.master() && env.master().enabled);
    t.pagehide(false);
    await env.run(500);
    const m = env.master();
    return { before, after: !!(m && m.enabled) };
  }, (r) => r.before && !r.after);

  await scenario('temporary tab ID: back/forward cache keeps ownership', async (env, source) => {
    const t = await startProfile1(env, source, { gm: 'noTab' });
    t.pagehide(true);
    await env.run(500);
    const hidden = !!(env.master() && env.master().enabled);
    t.pageshow();
    await env.run(1500);
    return { hidden, video: t.dummyPlaying('video') };
  }, (r) => r.hidden && r.video);

  await scenario('slow GM_getTab: a tap during startup works at once', async (env, source) => {
    const t = env.tab(source, { getTabDelay: 3000 });
    await env.run(100);
    await t.tap();
    await env.run(300);
    const early = { enabled: t.attr('data-ffka-enabled'), video: t.dummyPlaying('video') };
    await env.run(9000);
    const m = env.master();
    return { early, late: { enabled: t.attr('data-ffka-enabled'), video: t.dummyPlaying('video'), stored: !!(m && m.enabled), temp: /Neuladen/.test(t.label() || ''), created: t.created.video } };
  }, (r) => r.early.enabled === 'true' && r.early.video && r.late.enabled === 'true' && r.late.video && r.late.stored && !r.late.temp && r.late.created === 1);

  await scenario('two taps during startup: the last one wins', async (env, source) => {
    const t = env.tab(source, { getTabDelay: 3000 });
    await env.run(100);
    await t.tap();
    await env.run(200);
    await t.tap();
    await env.run(9000);
    const m = env.master();
    return { enabled: t.attr('data-ffka-enabled'), video: !!t.dummy('video'), stored: !!(m && m.enabled) };
  }, (r) => r.enabled === 'false' && !r.video && !r.stored);

  await scenario('badge shows "active in another tab" and drops it when the owner is gone', async (env, source) => {
    const a = await startProfile2(env, source);
    const b = env.tab(source);
    await env.run(1000);
    const fresh = { elsewhere: b.attr('data-ffka-elsewhere'), dashed: b.badge().style.props['border-style'], label: /anderen Tab/.test(b.label() || '') };
    await env.run(240000);
    const stillAlive = b.attr('data-ffka-elsewhere');
    a.kill();
    await env.run(240000);
    return { fresh, stillAlive, afterDeath: b.attr('data-ffka-elsewhere'), beats: env.writes(BEAT_KEY) };
  }, (r) => r.fresh.elsewhere === 'true' && r.fresh.dashed === 'dashed' && r.fresh.label && r.stillAlive === 'true' && r.afterDeath === 'false' && r.beats >= 6 && r.beats <= 12);

  await scenario('loop length below 4 s in the settings is raised to 4 s', async (env, source) => {
    const patched = replaceAll(source, 'AudioLoopDurationSeconds: 4', 'AudioLoopDurationSeconds: 1');
    const t = await startProfile2(env, patched);
    return { bytes: t.blobSizes[0], audio: t.dummyPlaying('audio') };
  }, (r) => r.bytes === 64044 && r.audio);

  await scenario('error text names the cause', async (env, source) => {
    const t = env.tab(source);
    await env.run(200);
    t.breakCanvas = true;
    await t.tap();
    await env.run(500);
    return { error: t.attr('data-ffka-error') };
  }, (r) => /Kein 2D-Canvas/.test(r.error || ''));

  await scenario('a second copy in the same document stays out', async (env, source) => {
    const t = env.tab(source);
    await env.run(200);
    t.inject(source);
    await env.run(200);
    await t.tap();
    await env.run(1000);
    return { badges: t.badgeCount(), video: t.created.video };
  }, (r) => r.badges === 1 && r.video === 1);

  await scenario('an unrelated button cannot prevent startup or be replaced', async (env, source) => {
    const t = env.tab('');
    const legacy = t.document.createElement('div');
    legacy.id = LEGACY_BADGE_ID;
    t.document.body.appendChild(legacy);
    t.inject(source);
    await env.run(200);
    await t.tap();
    await env.run(1000);
    return { own: t.badgeCount(), intact: t.document.getElementById(LEGACY_BADGE_ID) === legacy, playing: t.dummyPlaying('video') };
  }, (r) => r.own === 1 && r.intact && r.playing);

  await scenario('the button only claims its own ID', async (env, source) => {
    const t = env.tab(source);
    await env.run(200);
    return { own: t.badgeCount(), other: !!t.document.getElementById(LEGACY_BADGE_ID) };
  }, (r) => r.own === 1 && !r.other);

  await scenario('helper media carry the marker that excludes them from page media', async (env, source) => {
    const t = await startProfile2(env, source);
    return { video: t.dummy('video').getAttribute(DUMMY_ATTR), audio: t.dummy('audio').getAttribute(DUMMY_ATTR) };
  }, (r) => r.video === 'video' && r.audio === 'audio');

  await scenario('going to the background checks the streams right away', async (env, source) => {
    const t = await startProfile1(env, source);
    await env.run(40000);
    const v = t.dummy('video');
    v._detached();                       // paused without any event reaching the script
    const calls = t.playCalls.video;
    t.setVisibility('hidden');
    await env.run(50);
    return { resumed: t.playCalls.video > calls, playing: t.dummyPlaying('video') };
  }, (r) => r.resumed && r.playing);

  await scenario('switch off: default restarts the tone after a pause from outside', async (env, source) => {
    const t = await startProfile2(env, source);
    const calls = t.playCalls.audio;
    t.dummy('audio').externalPause();
    await env.run(60000);
    return { audio: t.dummyPlaying('audio'), calls: t.playCalls.audio - calls };
  }, (r) => r.audio && r.calls === 1);

  await scenario('switch on: tone stays paused until the user returns', async (env, source) => {
    const patched = replaceAll(source, 'AudioYieldToExternalPause: false', 'AudioYieldToExternalPause: true');
    const t = await startProfile2(env, patched);
    const calls = t.playCalls.audio;
    t.dummy('audio').externalPause();
    await env.run(300000);
    const held = { audio: t.dummyPlaying('audio'), video: t.dummyPlaying('video'), state: t.attr('data-ffka-audio'), calls: t.playCalls.audio - calls, health: t.attr('data-ffka-health') };
    t.setVisibility('hidden');
    await env.run(1000);
    t.setVisibility('visible');
    await env.run(7000);
    return { held, back: { audio: t.dummyPlaying('audio'), state: t.attr('data-ffka-audio') } };
  }, (r) => !r.held.audio && r.held.video && r.held.state === 'held' && r.held.calls === 0 && r.held.health === 'ok' && r.back.audio && r.back.state === 'playing');

  await scenario('no change listeners: media in another tab still pauses the tone', async (env, source) => {
    const a = await startProfile2(env, source, { gm: 'noListener' });
    const b = env.tab(source, { gm: 'noListener' });
    await env.run(300);
    const real = b.createReal({ muted: false });
    real.simPlay();
    await env.run(30000);
    const during = a.attr('data-ffka-audio');
    real.simPause();
    await env.run(30000);
    return { during, after: a.attr('data-ffka-audio') };
  }, (r) => r.during === 'yielded' && r.after === 'playing');

  await scenario('long press during startup starts profile 2 at once', async (env, source) => {
    const t = env.tab(source, { getTabDelay: 3000 });
    await env.run(100);
    await t.longPress(800);
    await env.run(300);
    const early = { profile: t.attr('data-ffka-profile'), audio: t.dummyPlaying('audio'), video: t.dummyPlaying('video') };
    await env.run(9000);
    const m = env.master();
    return { early, late: { audio: t.dummyPlaying('audio'), storedProfile: m && m.enabled ? m.profile : 0, audioCreated: t.created.audio } };
  }, (r) => r.early.profile === '2' && r.early.audio && r.early.video && r.late.audio && r.late.storedProfile === 2 && r.late.audioCreated === 1);

  await scenario('re-stamped tap followed at once by switching off ends up off', async (env, source) => {
    const b = env.tab(source, { perfLag: 3600000 });
    await env.run(5200);
    b.dropListeners = true;
    const a = env.tab(source);
    await env.run(200);
    await a.tap();
    await env.run(600);
    env.wallShift = -3600000;
    await b.tap();
    await b.tap();
    await env.run(8000);
    const m = env.master();
    return { a: a.attr('data-ffka-enabled'), b: b.attr('data-ffka-enabled'), stored: !!(m && m.enabled), leftovers: !!b.dummy('video') || !!a.dummy('video') };
  }, (r) => r.a === 'false' && r.b === 'false' && !r.stored && !r.leftovers);

  await scenario('storage fails while this tab is the owner, then recovers', async (env, source) => {
    const t = await startProfile2(env, source);
    t.gmFail = true;
    await env.run(40000);
    const during = { audio: t.dummyPlaying('audio'), video: t.dummyPlaying('video'), coord: t.attr('data-ffka-coordination') };
    t.gmFail = false;
    await env.run(70000);
    return { during, after: { audio: t.dummyPlaying('audio'), coord: t.attr('data-ffka-coordination'), health: t.attr('data-ffka-health') } };
  }, (r) => r.during.audio && r.during.video && r.during.coord === 'local' && r.after.audio && r.after.coord === 'shared' && r.after.health === 'ok');

  await scenario('storage is broken from the start, then recovers', async (env, source) => {
    const t = env.tab(source, { gmFail: true });
    await env.run(300);
    const start = t.attr('data-ffka-coordination');
    await t.tap();
    await env.run(1500);
    const during = { enabled: t.attr('data-ffka-enabled'), video: t.dummyPlaying('video') };
    t.gmFail = false;
    await env.run(70000);
    const m = env.master();
    return { start, during, after: { stored: !!(m && m.enabled), coord: t.attr('data-ffka-coordination'), video: t.dummyPlaying('video') } };
  }, (r) => r.start === 'local' && r.during.enabled === 'true' && r.during.video && r.after.stored && r.after.coord === 'shared' && r.after.video);

  await scenario('switching off during a storage failure is published after recovery', async (env, source) => {
    const t = await startProfile1(env, source);
    t.gmFail = true;
    await t.tap();
    await env.run(1500);
    const during = { enabled: t.attr('data-ffka-enabled'), stored: !!(env.master() && env.master().enabled) };
    t.gmFail = false;
    await env.run(70000);
    const m = env.master();
    return { during, after: { enabled: t.attr('data-ffka-enabled'), stored: !!(m && m.enabled), video: !!t.dummy('video') } };
  }, (r) => r.during.enabled === 'false' && r.during.stored && r.after.enabled === 'false' && !r.after.stored && !r.after.video);

  await scenario('two tabs, storage broken in one: both resolve to one owner afterwards', async (env, source) => {
    const a = await startProfile1(env, source);
    const b = env.tab(source);
    await env.run(300);
    b.gmFail = true;
    await b.tap();
    await env.run(3000);
    const split = { a: a.dummyPlaying('video'), b: b.dummyPlaying('video') };
    b.gmFail = false;
    await env.run(70000);
    return { split, after: { a: a.attr('data-ffka-enabled'), aVideo: !!a.dummy('video'), b: b.attr('data-ffka-enabled'), bVideo: b.dummyPlaying('video') } };
  }, (r) => r.split.b && r.after.a === 'false' && !r.after.aVideo && r.after.b === 'true' && r.after.bVideo);

  await scenario('watchdog interval equal to the loop length causes no false rebuild', async (env, source) => {
    const patched = replaceAll(source, 'RetryIntervalMs: 5000', 'RetryIntervalMs: 4000');
    const t = await startProfile2(env, patched);
    await env.run(1800000);
    return { audio: t.created.audio, video: t.created.video, playing: t.dummyPlaying('audio') };
  }, (r) => r.audio === 1 && r.video === 1 && r.playing);

  await scenario('video blocked after reload (strict autoplay) starts on the next touch', async (env, source) => {
    const t = await startProfile1(env, source);
    const t2 = await t.reload({ blockMutedVideo: true });
    await env.run(1500);
    const before = { video: t2.dummyPlaying('video'), state: t2.attr('data-ffka-video') };
    await t2.pageTap();
    await env.run(1000);
    return { before, after: { video: t2.dummyPlaying('video'), state: t2.attr('data-ffka-video'), armed: t2.window.listenerCount('click') } };
  }, (r) => !r.before.video && r.before.state === 'blocked' && r.after.video && r.after.state === 'playing' && r.after.armed === 0);

  await scenario('mouse long press and keyboard toggle', async (env, source) => {
    const t = env.tab(source);
    await env.run(200);
    await t.longPress(800, 'mouse');
    await env.run(1000);
    const mouse = { profile: t.attr('data-ffka-profile'), audio: t.dummyPlaying('audio') };
    await t.keyTap('Enter');
    await env.run(1000);
    const off = t.attr('data-ffka-enabled');
    await t.keyTap(' ');
    await env.run(1000);
    return { mouse, off, on: t.attr('data-ffka-enabled'), profile: t.attr('data-ffka-profile') };
  }, (r) => r.mouse.profile === '2' && r.mouse.audio && r.off === 'false' && r.on === 'true' && r.profile === '1');

  await scenario('blocked tone, then switched off: gesture listeners are removed', async (env, source) => {
    const t = await startProfile2(env, source);
    const t2 = await t.reload();
    await env.run(1500);
    const armed = t2.window.listenerCount('pointerup');
    t2.sticky = false;
    const b = t2.badge();
    require('./harness.js').fire(t2, b, 'pointerdown', { pointerType: 'touch' });
    await env.run(60);
    require('./harness.js').fire(t2, b, 'pointerup', { pointerType: 'touch' });
    await env.run(1500);
    const m = env.master();
    return { armed, after: t2.window.listenerCount('pointerup'), enabled: t2.attr('data-ffka-enabled'), stored: !!(m && m.enabled) };
  }, (r) => r.armed === 1 && r.after === 0 && r.enabled === 'false' && !r.stored);

  await scenario('owner heartbeat switched off: no extra writes, badge keeps showing the owner', async (env, source) => {
    const patched = replaceAll(source, 'OwnerHeartbeatIntervalMs: 30000', 'OwnerHeartbeatIntervalMs: 0');
    const a = await startProfile1(env, patched);
    const b = env.tab(patched);
    await env.run(300000);
    return { beats: env.writes(BEAT_KEY), elsewhere: b.attr('data-ffka-elsewhere'), a: a.dummyPlaying('video') };
  }, (r) => r.beats === 0 && r.elsewhere === 'true' && r.a);

  await scenario('position follows frames only (Chromium-like): no false rebuild in 30 min', async (env, source) => {
    const t = await startProfile1(env, source, { engine: 'blink', frameDrivenVideoTime: true });
    await env.run(1800000);
    return { video: t.created.video, playing: t.dummyPlaying('video'), frames: t.requestFrames };
  }, (r) => r.video === 1 && r.playing);

  await scenario('same with one frame every 20 s (CanvasStreamFps 0.05)', async (env, source) => {
    const patched = replaceAll(source, 'CanvasStreamFps: 0.2', 'CanvasStreamFps: 0.05');
    const t = await startProfile1(env, patched, { engine: 'blink', frameDrivenVideoTime: true });
    await env.run(1800000);
    return { video: t.created.video, playing: t.dummyPlaying('video') };
  }, (r) => r.video === 1 && r.playing);

  await scenario('reload of the owner tab resumes without a tap', async (env, source) => {
    const t = await startProfile1(env, source);
    const t2 = await t.reload();
    await env.run(1500);
    const m = env.master();
    return { enabled: t2.attr('data-ffka-enabled'), video: t2.dummyPlaying('video'), stored: !!(m && m.enabled), master: t2.attr('data-ffka-master') };
  }, (r) => r.enabled === 'true' && r.video && r.stored && r.master === 'true');

  await scenario('profile switch 1 -> 2 -> off in quick succession', async (env, source) => {
    const t = await startProfile1(env, source);
    await t.longPress(800);
    await env.run(50);
    const mid = { profile: t.attr('data-ffka-profile'), audio: t.dummyPlaying('audio') };
    await t.tap();
    await env.run(3000);
    const m = env.master();
    return { mid, enabled: t.attr('data-ffka-enabled'), stored: !!(m && m.enabled), leftovers: !!t.dummy('audio') || !!t.dummy('video') };
  }, (r) => r.mid.profile === '2' && r.enabled === 'false' && !r.stored && !r.leftovers);

  await scenario('stalled tone (not only video) is rebuilt', async (env, source) => {
    const t = await startProfile2(env, source);
    await env.run(20000);
    const first = t.dummy('audio');
    first._frozen = true;
    await env.run(30000);
    return { rebuilt: t.dummy('audio') !== first, playing: t.dummyPlaying('audio'), created: t.created.audio, video: t.created.video };
  }, (r) => r.rebuilt && r.playing && r.created === 2 && r.video === 1);

  await scenario('replacement cannot start in the background: the old stream is kept', async (env, source) => {
    const t = await startProfile1(env, source);
    await env.run(20000);
    const first = t.dummy('video');
    first._frozen = true;
    t.videoMode = 'hang';
    await env.run(300000);
    const dummies = () => t.document._all().filter((n) => n.tagName === 'VIDEO' && n.getAttribute(DUMMY_ATTR) !== null).length;
    const kept = { same: t.dummy('video') === first, playing: t.dummyPlaying('video'), created: t.created.video, inDom: dummies(), enabled: t.attr('data-ffka-enabled') };
    t.videoMode = 'ok';
    t.setVisibility('hidden');
    await env.run(1000);
    t.setVisibility('visible');
    await env.run(60000);
    return { kept, back: { replaced: t.dummy('video') !== first, playing: t.dummyPlaying('video'), inDom: dummies() } };
  }, (r) => r.kept.same && r.kept.playing && r.kept.created === 2 && r.kept.inDom === 1 && r.kept.enabled === 'true' && r.back.replaced && r.back.playing && r.back.inDom === 1);

  await scenario('stalled tone while page media starts: no stray replacement', async (env, source) => {
    const t = await startProfile2(env, source);
    await env.run(20000);
    t.dummy('audio')._frozen = true;
    t.audioMode = 'hang';
    await env.run(16500);
    const real = t.createReal({ muted: false });
    real.simPlay();
    await env.run(20000);
    const audios = t.document._all().filter((n) => n.tagName === 'AUDIO' && n.getAttribute(DUMMY_ATTR) !== null).length;
    t.audioMode = 'ok';
    real.simPause();
    await env.run(8000);
    return { audios, state: t.attr('data-ffka-audio'), playing: t.dummyPlaying('audio') };
  }, (r) => r.audios === 1 && r.state === 'playing' && r.playing);

  await scenario('soak: 30 min with media, visibility changes and a second tab', async (env, source) => {
    const a = await startProfile2(env, source);
    const b = env.tab(source);
    await env.run(500);
    const realA = a.createReal({ muted: false });
    const realB = b.createReal({ muted: false });
    for (let i = 0; i < 30; i += 1) {
      if (i % 3 === 0) realA.simPlay();
      if (i % 3 === 1) realA.simPause();
      if (i % 5 === 2) realB.simPlay();
      if (i % 5 === 4) realB.simPause();
      if (i % 4 === 1) a.setVisibility('hidden');
      if (i % 4 === 3) a.setVisibility('visible');
      await env.run(60000);
    }
    realA.simPause();
    realB.simPause();
    a.setVisibility('visible');
    await env.run(20000);
    return {
      audio: a.dummyPlaying('audio'), video: a.dummyPlaying('video'), state: a.attr('data-ffka-audio'),
      health: a.attr('data-ffka-health'), timersA: env.sched.liveTimers(a), timersB: env.sched.liveTimers(b),
      createdVideo: a.created.video, createdAudio: a.created.audio, signalWrites: env.writes(SIGNAL_KEY), masterWrites: env.writes(MASTER_KEY)
    };
  }, (r) => r.audio && r.video && r.state === 'playing' && r.health === 'ok' && r.timersA <= 8 && r.timersB <= 6 && r.createdVideo === 1 && r.createdAudio === 1 && r.masterWrites <= 2);

  const width = Math.max(...rows.map((row) => row.name.length));
  for (const row of rows) {
    console.log((row.ok ? 'PASS' : 'FAIL') + '  ' + row.name.padEnd(width));
    if (verbose || !row.ok) console.log('        result: ' + JSON.stringify(row.result));
    if (row.errors.length) console.log('        errors: ' + row.errors.slice(0, 3).join(' | '));
  }
  console.log('\n' + (rows.length - failures) + '/' + rows.length + ' scenarios pass');
  process.exit(failures ? 1 : 0);
})();
