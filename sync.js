'use strict';
// Keeps this device the same as your others, through your own private GitHub repository. Here: the training log, in one file,
// and the link itself. The food and body part (foodsync.js) follows in the same round, so there is one writer at a time.
// Only talks to api.github.com, and only once you have linked the device.
const Sync = (() => {
  const API = 'https://api.github.com/repos/', FILE = 'training-log.json', EVERY = 20000;
  const {$, esc, toast, show, close, acts} = UI;
  let cfg = null, state = '', timer = null, again = false, running = null, asked = false, hold = 0;

  // ------------------------------------------------------------ GitHub
  const enc = t => enc64(new TextEncoder().encode(t));
  const enc64 = b => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s); };
  const dec = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0)));
  class Stop extends Error {}
  async function call(k, path, o) {
    o = o || {};
    const h = Object.assign({Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + k.key, 'X-GitHub-Api-Version': '2022-11-28'}, o.headers), quit = new AbortController(), t = setTimeout(() => quit.abort(), 30000);
    try { return await fetch(API + encodeURIComponent(k.owner) + '/' + encodeURIComponent(k.repo) + path, {method: o.method || 'GET', headers: h, body: o.body, cache: 'no-store', signal: quit.signal}); } finally { clearTimeout(t); }
  }
  function check(r) {
    if (r.status === 401) throw new Stop('The access key no longer works. Make a new one and link this device again.');
    if (r.status === 429 || (r.status === 403 && (r.headers.get('x-ratelimit-remaining') === '0' || r.headers.get('retry-after')))) { hold = Date.now() + Math.min(3600, Number(r.headers.get('retry-after')) || 60) * 1000; throw new Error('GitHub asks to wait a little'); }
    if (r.status === 403) throw new Stop('The access key may not write. It needs Contents: Read and write.');
    if (!r.ok) throw new Error('GitHub answered ' + r.status);
  }
  // {same: true} | {none: true} | {sha, text}
  async function get(k) {
    const r = await call(k, '/contents/' + FILE, {headers: k.etag ? {'If-None-Match': k.etag} : {}});
    if (r.status === 304) return {same: true};
    if (r.status === 404) {
      const p = await call(k, ''); if (p.status === 404) throw new Stop('Your private repository was not found with this key.');
      check(p); return {none: true};
    }
    check(r);
    const j = await r.json(); let text = j.content ? dec(j.content) : '';
    if (!text) { const w = await call(k, '/contents/' + FILE, {headers: {Accept: 'application/vnd.github.raw+json'}}); check(w); text = await w.text(); }
    return {sha: j.sha, text: text, etag: r.headers.get('etag')};
  }
  // The new sha, or '' when another device was first.
  async function put(k, text, sha) {
    const b = {message: 'Training log ' + new Date().toISOString().slice(0, 16).replace('T', ' '), content: enc(text)}; if (sha) b.sha = sha;
    const r = await call(k, '/contents/' + FILE, {method: 'PUT', body: JSON.stringify(b)});
    if (r.status === 409 || r.status === 422) return '';
    if (r.status === 404) throw new Stop('The access key may not write. It needs Contents: Read and write.');
    check(r);
    return (await r.json()).content.sha;
  }

  // ------------------------------------------------------------ one round
  const say = s => { if (s === state) return; state = s; UI.status(); };
  const remember = () => Store.meta('sync', cfg);
  const changed = (a, b) => (a.touched || 0) !== (b.touched || 0);
  async function round() {
    cfg = await Store.meta('sync');
    if (!cfg || cfg.stop) return;
    if (!navigator.onLine || Date.now() < hold) { say('off'); return; }
    for (let i = 0; i < 5; i++) {
      await UI.saved();
      const text = await Store.load(); let mine = text ? JSON.parse(text) : null; if (mine && mine.sample) mine = null;
      const base = cfg.base ? JSON.parse(cfg.base) : null, r = await get(cfg);
      // An older copy that GitHub still hands out for a moment is not news.
      const news = !r.same && !r.none && r.sha !== cfg.sha && !(cfg.seen || []).includes(r.sha);
      if (news) {
        const x = Core.readBackup(r.text); if (!x.ok) throw new Stop(/newer/.test(x.msg) ? 'Another device has a newer version of the app. Update this one.' : 'The log in your repository could not be read.');
        // Older than what both had, and never seen: GitHub is behind, or someone put an old file back. Believe it once it stays.
        const raw = JSON.parse(r.text); if (base && (raw.touched || 0) < (base.touched || 0)) { if (!cfg.odd || cfg.odd.sha !== r.sha) { cfg.odd = {sha: r.sha, at: Date.now()}; await remember(); } if (Date.now() - cfg.odd.at < 90000) return true; }
        delete cfg.odd; delete raw.food; delete raw.photos;
        const dirty = mine && (base ? changed(mine, base) : !(mine.touched && mine.touched === raw.touched));
        let out = raw;
        if (dirty) {
          if (!base && !cfg.choice) { choose(mine, raw); return; }
          if (base) { out = Merge.merge(base, mine, raw); out.touched = Date.now(); try { Core.compute(clone_(out), new Date()); } catch (e) { out = (mine.touched || 0) > (raw.touched || 0) ? mine : raw; } }
          else if (cfg.choice === 'mine') { out = mine; out.touched = Date.now(); }
          // Another program is on screen there than here: what was logged in the one that goes away belongs to its stored copy.
          if ((mine.v > 2 || raw.v > 2) && Merge.line(mine) !== Merge.line(raw) && !await FoodSync.fold(cfg, api, base, Merge.line(out) === Merge.line(mine) ? raw : mine)) { again = true; return; }
        }
        // Not under your fingers: wait until the panel is closed.
        if (UI.busy()) { again = true; return; }
        if (!await UI.apply(out, mine ? mine.touched || 0 : 0, dirty && (!base || out === mine || out === raw), text || '')) continue;      // you changed something meanwhile
        cfg.base = r.text; cfg.sha = r.sha; cfg.etag = r.etag; cfg.choice = ''; seen(r.sha); await remember();
        if (!dirty || !changed(out, raw)) break;
        continue;
      }
      if (!r.same && !r.none) { if (r.sha === cfg.sha) cfg.etag = r.etag; else { again = true; return; } }
      if (r.none && !cfg.seen) cfg.sha = '';
      if (!mine || (base && !r.none && !changed(mine, base))) break;
      const sha = await put(cfg, text, r.none ? '' : cfg.sha);
      if (!sha) { cfg.etag = ''; await remember(); await new Promise(ok => setTimeout(ok, 400 * (i + 1))); continue; }
      cfg.base = text; cfg.sha = sha; cfg.etag = ''; seen(sha); await remember();
      const now = UI.S; if (!now || !changed(now, mine)) break;
    }
    return true;
  }
  // Food first when stored programs are waiting: a switch must never arrive before the program it put away.
  const api = {call, check, Stop, enc64};
  // The program on screen went on from an older stored version than there is now (the other device logged in it before you switched
  // here): what is newer in the stored one is added. What you see keeps its plan; the later of two values of a set counts.
  async function absorb() {
    const s = UI.S, d = s && s.v > 2 && s.line && !s.sample && Food.all()['prog-' + s.line.id]; if (!d || !d.x) return true;
    const x = JSON.parse(d.x); if ((x.touched || 0) === (s.line.src || 0)) return true; if (UI.busy()) return false;
    await UI.saved(); const mine = clone_(UI.S); if (UI.stale || !UI.S || Merge.line(mine) !== Merge.line(s)) return false;      // stale: another window stored more, that is taken over first
    const out = JSON.parse(Merge.program('', JSON.stringify(mine), d.x, true)); delete out.paused; Core.SHARED.forEach(k => { if (mine[k] === undefined) delete out[k]; else out[k] = mine[k]; });
    out.body = mine.body; out.line = Object.assign({}, mine.line, {src: x.touched || 0}); out.touched = Math.max(Date.now(), (mine.touched || 0) + 1);
    await UI.apply(out, mine.touched || 0, false); return false;      // and once more, to send it
  }
  async function both() {
    cfg = await Store.meta('sync'); if (cfg && !cfg.stop && navigator.onLine && Date.now() >= hold && FoodSync.waiting('prog-') && !await FoodSync.round(cfg, api)) { again = true; return; }
    const done = await round(); if (!cfg || cfg.stop || !navigator.onLine || Date.now() < hold) return;
    if (!await FoodSync.round(cfg, api)) { again = true; return; }
    if (!await absorb()) { again = true; return; }
    if (!done) return;
    cfg.last = Date.now(); await remember(); say('ok');
    if ($('syncline')) $('syncline').textContent = 'Synced ' + clock();
  }
  const seen = sha => { cfg.seen = (cfg.seen || []).filter(x => x !== sha).concat([sha]).slice(-60); };
  // One at a time, also when the app is open in two tabs.
  function run() {
    if (running) { again = true; return running; }
    again = false;
    const go = () => both().catch(async e => {
      if (e instanceof Stop) { if (cfg) { cfg.stop = e.message; await remember(); } say('stop'); return; }
      say('off');
    });
    running = (navigator.locks ? navigator.locks.request('training-sync', go) : go()).finally(() => { running = null; if (again && !UI.busy()) soon(1500); });
    return running;
  }
  function soon(ms) { if (!cfg) return; clearTimeout(timer); timer = setTimeout(run, ms === undefined ? 2500 : ms); }
  document.addEventListener('visibilitychange', () => { if (cfg) { clearTimeout(timer); run(); } });
  window.addEventListener('online', () => soon(500));
  setInterval(() => { if (cfg && document.visibilityState === 'visible') run(); }, EVERY);

  // ------------------------------------------------------------ linking
  function choose(mine, theirs) {
    if (asked || UI.busy()) { again = !asked; return; }
    asked = true;
    const d = s => esc(s.name) + ', ' + (Core.countSets(s) + (s.past || []).reduce((a, b) => a + b.sessions.reduce((c, x) => c + (x.sets ? x.sets.length : 0), 0), 0)) + ' sets logged';
    show('<h2 id="sheet-title">Which log do you want on both?</h2><p class="sub">This device and your repository each have one. The other is kept on this device under Programs and backups. Food and body are not part of this: those are put together.</p><div class="list">' +
      '<button data-act="syncchoice" data-v="theirs">The synced one<small>' + d(theirs) + '</small></button><button data-act="syncchoice" data-v="mine">The one on this device<small>' + d(mine) + '</small></button></div>', {kind: 'choice'});
  }
  const owner = () => (/\.github\.io$/.test(location.hostname) ? location.hostname.split('.')[0] : '');
  function linkForm() {
    const o = (cfg && cfg.owner) || owner(), url = 'https://github.com/settings/personal-access-tokens/new?name=Training+app&description=Keeps+the+training+log+the+same+on+my+devices&expires_in=365&contents=write' + (o ? '&target_name=' + encodeURIComponent(o) : '');
    show('<h2 id="sheet-title">Link this device</h2><ol class="steps"><li><a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">Make an access key on GitHub</a>. Under Repository access, pick <b>Only select repositories</b> and choose <b>training-data</b>. Then press Generate token.</li><li>Copy the key and paste it here. It stays on this device.</li></ol>' +
      '<label class="lab">Access key<input class="field" id="s-key" type="password" autocomplete="off" spellcheck="false"></label><label class="lab">GitHub name<input class="field" id="s-owner" autocomplete="off" autocapitalize="none" value="' + esc(o) + '"></label><label class="lab">Private repository<input class="field" id="s-repo" autocomplete="off" autocapitalize="none" value="' + esc((cfg && cfg.repo) || 'training-data') + '"></label>' +
      '<p class="err" id="s-err" role="alert"></p><div class="row"><button class="btn" data-act="close">Cancel</button><button class="btn main" data-act="synclink">Link</button></div>', {kind: 'link'});
  }
  async function link() {
    const k = {key: $('s-key').value.trim(), owner: $('s-owner').value.trim(), repo: $('s-repo').value.trim()}, bad = m => { if ($('s-err')) $('s-err').textContent = m; };
    if (!k.key || !k.owner || !k.repo) return bad('Fill in all three.');
    bad('Checking…');
    try {
      const r = await call(k, '');
      if (r.status === 401) return bad('GitHub does not accept this key. Copy it again, all of it.');
      if (r.status === 404) return bad('No repository with that name for this key. Did you choose training-data when making it?');
      check(r);
      // Workout logs do not belong where everyone can read them.
      if ((await r.json()).private !== true) return bad('That repository is public, so your log would be too. Use a private one.');
    } catch (e) { return bad(e instanceof Stop ? e.message : 'No answer from GitHub. Check your internet.'); }
    if (!cfg || cfg.owner !== k.owner || cfg.repo !== k.repo) cfg = Object.assign(k, {base: '', sha: '', etag: '', seen: null}); else { cfg.key = k.key; delete cfg.stop; }
    asked = false; await remember(); state = ''; close(); toast('Linked. Syncing now.'); UI.status(); soon(300);
  }
  function clock() { const t = new Date(cfg.last); return Core.isoOf(t) === Core.isoOf(new Date()) ? 'at ' + t.getHours() + ':' + String(t.getMinutes()).padStart(2, '0') : UI.ago(cfg.last); }
  function card() {
    const t = cfg && cfg.last, when = t ? clock() : '';
    if (!cfg) return '<section class="card"><h2>Same on phone and computer</h2><p>Link each device once. Your workouts, food diary, own foods and recipes, measurements, fasts and photos are then the same on all of them. A change usually shows up within half a minute when both are open and online.</p><button class="btn wide" data-act="syncform">Link this device</button></section>';
    const line = cfg.stop ? 'Not syncing' : state === 'off' ? 'Waiting for internet' : t ? 'Synced ' + when : 'Syncing…';
    return '<section class="card"><h2>Same on phone and computer</h2><p class="strong" id="syncline">' + line + '</p><p>' + (cfg.stop ? esc(cfg.stop) : state === 'off' ? 'Your changes are safe on this device and go out by themselves later.' : 'Workouts, food diary, own foods and recipes, measurements, fasts and photos. A change goes out about 3 seconds after you make it, through your private repository ' + esc(cfg.repo) + '. Without internet it goes out later by itself.') + (FoodSync.trouble ? '</p><p class="err">' + esc(FoodSync.trouble) : '') + '</p><div class="row"><button class="btn" data-act="syncoff">Unlink</button>' +
      (cfg.stop ? '<button class="btn main" data-act="syncform">Link again</button>' : '<button class="btn" data-act="syncnow">Sync now</button>') + '</div></section>';
  }
  Object.assign(acts, {
    syncform: linkForm, synclink: link, syncnow: () => { toast('Syncing…'); run().then(() => toast(cfg && cfg.stop ? cfg.stop : state === 'off' ? 'No internet, or GitHub does not answer.' : 'Synced')); },
    syncchoice: async b => { cfg.choice = b.dataset.v; asked = false; await remember(); close(); soon(300); },
    syncoff: () => show('<h2 id="sheet-title">Unlink this device?</h2><p class="sub">Everything stays on this device, but changes no longer reach your other devices.</p><div class="row"><button class="btn" data-act="close">Cancel</button><button class="btn main" data-act="syncoffnow">Unlink</button></div>', {kind: 'unlink'}),
    syncoffnow: async () => { if (running) await running; await Store.meta('sync', null); cfg = null; state = ''; close(); toast('Unlinked. You can also delete the key on GitHub.'); UI.status(); }
  });
  async function start() { cfg = (await Store.meta('sync')) || null; if (cfg && /newer version/.test(cfg.stop || '')) { cfg.stop = ''; cfg.etag = ''; await remember(); }     // this is that newer version
    if (cfg) { if (cfg.stop) state = 'stop'; UI.status(); run(); } }
  return {start, soon, card, run, absorb, api: () => (cfg && !cfg.stop ? {k: cfg, call, check} : null), get on() { return !!cfg && !cfg.stop; }, get stopped() { return cfg && cfg.stop; }, get again() { return again; }};
})();
