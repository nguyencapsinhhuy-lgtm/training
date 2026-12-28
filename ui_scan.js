'use strict';
// The camera: barcodes, nutrition labels (read on the device, see ocr/) and photos for notes.
(() => {
  const FoodUI = window.FoodUI = window.FoodUI || {}, {esc, $} = UI;
  const buzz = p => Motion.buzz(p), canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const ctx = c => c.getContext('2d', {willReadFrequently: true});
  const toBlob = (c, q) => new Promise((ok, bad) => c.toBlob(b => (b ? ok(b) : bad(new Error('no picture'))), 'image/jpeg', q || .85));
  // A part of a picture or video frame, turned and scaled so its long side is at most max (or exactly, with up).
  function cut(src, r, max, turn, up) {
    r = r || {x: 0, y: 0, w: src.videoWidth || src.width, h: src.videoHeight || src.height};
    let k = max / Math.max(r.w, r.h); if (!up) k = Math.min(1, k);
    const w = r.w * k, h = r.h * k, a = (turn || 0) * Math.PI / 180, cos = Math.abs(Math.cos(a)), sin = Math.abs(Math.sin(a)), c = canvas(w * cos + h * sin, w * sin + h * cos), g = ctx(c);
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.translate(c.width / 2, c.height / 2); g.rotate(a); g.imageSmoothingQuality = 'high'; g.drawImage(src, r.x, r.y, r.w, r.h, -w / 2, -h / 2, w, h); return c;
  }
  const pixels = c => ctx(c).getImageData(0, 0, c.width, c.height);
  async function decode(blob) {
    try { return await createImageBitmap(blob, {imageOrientation: 'from-image'}); }
    catch (e) { const u = URL.createObjectURL(blob), i = new Image(); try { i.src = u; await i.decode(); return i; } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); } }
  }
  let picker = null;
  function pick(camera, on) {
    picker = document.createElement('input'); picker.type = 'file'; picker.accept = 'image/*'; if (camera) picker.capture = 'environment';
    picker.onchange = () => { const f = picker.files[0]; if (f) on(f); }; picker.click();
  }

  // ------------------------------------------------------------ panels
  // Opens on top of a panel that is already there, so that "back" returns to it.
  function start(p) { const base = UI.panel && UI.panel.kind === 'kit' ? Kit.depth : 0; if (base) Kit.push(p); else Kit.open(p); return base; }
  const leave = base => { const n = Kit.depth - base; if (n > 0) Kit.pop(n); };
  const mine = p => Kit.top() === p && !$('sheet').hidden;

  // ------------------------------------------------------------ the camera
  const cam = {n: 0, stream: null, video: null, torch: false, timer: 0, want: null};
  function halt() {
    cam.n++; clearTimeout(cam.timer); cam.torch = false;
    if (cam.stream) cam.stream.getTracks().forEach(t => t.stop()); cam.stream = null; if (cam.video) cam.video.srcObject = null; cam.video = null;
  }
  const stop = () => { halt(); cam.want = null; };
  const running = box => !!(cam.stream && cam.video && box.contains(cam.video));
  // box: the .s-view element. ready(video) once a picture is coming in.
  async function begin(box, ready) {
    halt(); if (!box) return; cam.want = {box: box, ready: ready};
    const n = cam.n, say = t => { const m = box.querySelector('.s-msg'); if (m) { m.textContent = t; m.hidden = !t; } };
    box.classList.remove('off', 'live', 'hit');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { box.classList.add('off'); say('This browser cannot open the camera here. You can still use a picture.'); return; }
    say('Starting the camera');
    let s;
    try { s = await navigator.mediaDevices.getUserMedia({audio: false, video: {facingMode: {ideal: 'environment'}, width: {ideal: 1920}, height: {ideal: 1080}}}); }
    catch (e) {
      if (n !== cam.n) return; box.classList.add('off'); const no = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
      say(no ? 'The camera is not allowed. ' + (matchMedia('(display-mode: standalone)').matches ? 'Hold the app’s icon, then tap App info and Permissions, to allow it.' : 'Tap the lock next to the address, then Permissions, to allow it.') + ' Or use a picture below.' : e && e.name === 'NotReadableError' ? 'Another app is using the camera. Close it, then tap here.' : 'No camera was found. You can use a picture below.');
      return;
    }
    const v = box.querySelector('video');
    if (n !== cam.n || !box.isConnected || !v) { s.getTracks().forEach(t => t.stop()); return; }
    cam.stream = s; cam.video = v; v.muted = true; v.srcObject = s;
    try { await v.play(); } catch (e) { /* starts by itself */ }
    if (n !== cam.n) return;
    say(''); box.classList.add('live');
    const track = s.getVideoTracks()[0], can = (track.getCapabilities && track.getCapabilities()) || {};
    if (can.focusMode && can.focusMode.includes('continuous')) track.applyConstraints({advanced: [{focusMode: 'continuous'}]}).catch(() => {});
    const t = box.querySelector('.s-torch'); if (t) { t.hidden = !can.torch; t.setAttribute('aria-pressed', 'false'); }
    if (ready) ready(v);
  }
  // The part of the video inside the frame on screen (object-fit: cover), a little wider.
  function framed(box, pad) {
    const v = cam.video; if (!v || !v.videoWidth) return null;
    const b = box.getBoundingClientRect(), f = box.querySelector('.s-frame').getBoundingClientRect(), k = Math.max(b.width / v.videoWidth, b.height / v.videoHeight) || 1, ox = (v.videoWidth - b.width / k) / 2, oy = (v.videoHeight - b.height / k) / 2;
    const px = f.width * pad / k, py = f.height * pad / k, x = Math.max(0, ox + (f.left - b.left) / k - px), y = Math.max(0, oy + (f.top - b.top) / k - py);
    return {x: x, y: y, w: Math.min(v.videoWidth - x, f.width / k + 2 * px), h: Math.min(v.videoHeight - y, f.height / k + 2 * py)};
  }
  const view = (kind, label) => '<div class="s-view s-' + kind + '" data-keep data-k="view-' + kind + '"><video playsinline muted aria-label="Camera"></video><div class="s-frame" aria-hidden="true"><i></i></div>' +
    '<button class="s-msg" data-act="s-retry" aria-live="polite" hidden></button><button class="s-torch" data-act="s-torch" aria-label="Light" aria-pressed="false" hidden><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v4l-2 3v11H9V10L7 7zM7 7h10M12 13v3"/></svg></button>' + (label ? '<p class="s-hint">' + esc(label) + '</p>' : '') + '</div>';
  document.addEventListener('visibilitychange', () => {
    const w = cam.want; if (!w) return;
    if (document.hidden) { if (cam.stream) { halt(); w.paused = true; } }
    else if (w.paused && w.box.isConnected && !$('sheet').hidden) begin(w.box, w.ready);
  });
  window.addEventListener('pagehide', halt);
  Object.assign(UI.acts, {
    's-retry': () => { const w = cam.want; if (w && w.box.isConnected) begin(w.box, w.ready); },
    's-torch': b => { const t = cam.stream && cam.stream.getVideoTracks()[0]; if (!t) return; cam.torch = !cam.torch; b.setAttribute('aria-pressed', String(cam.torch)); t.applyConstraints({advanced: [{torch: cam.torch}]}).catch(() => { b.hidden = true; }); }
  });

  // ------------------------------------------------------------ reading barcodes
  let detector;                     // undefined: not asked yet; null: this browser has none
  async function native() {
    if (detector !== undefined) return detector;
    let d = null;
    try { if ('BarcodeDetector' in window) { const have = await BarcodeDetector.getSupportedFormats(), f = ['ean_13', 'ean_8', 'upc_a', 'upc_e'].filter(x => have.includes(x)); if (f.length) d = new BarcodeDetector({formats: f}); } } catch (e) { /* the app's own reader takes over */ }
    return (detector = d);
  }
  // UPC-E is a short way of writing a UPC-A.
  function longE(c) {
    if (c.length !== 8) return c; const d = c.slice(1, 7), l = d[5];
    const m = l < '3' ? d.slice(0, 2) + l + '0000' + d.slice(2, 5) : l === '3' ? d.slice(0, 3) + '00000' + d.slice(3, 5) : l === '4' ? d.slice(0, 4) + '00000' + d[4] : d.slice(0, 5) + '0000' + l;
    return c[0] + m + c[7];
  }
  // With the phone's own reader: a code or ''. null: there is none.
  async function detect(c) {
    const d = await native();
    if (d) {
      try { for (const x of await d.detect(c)) { const v = x.format === 'upc_e' ? longE(x.rawValue) : x.rawValue; if (Parse.okCode(v)) return v; } return ''; }
      catch (e) { detector = null; }
    }
    return null;
  }
  const appRead = (c, quick) => Parse.barcode(pixels(c), quick);
  // One still picture: several ways of looking at it, until two agree.
  async function fromPicture(img) {
    const first = await detect(cut(img, null, 1800)); if (first) return first;
    const W = img.width, H = img.height, seen = {};
    for (const [part, turn, max] of [[1, 0, 1100], [.7, 0, 1100], [1, 90, 1100], [.45, 0, 900], [1, 0, 1700], [1, -28, 1100], [1, 28, 1100], [.7, 90, 900], [1, 62, 1100], [1, -62, 1100], [.7, 0, 700]]) {
      const c = appRead(cut(img, {x: W * (1 - part) / 2, y: H * (1 - part) / 2, w: W * part, h: H * part}, max, turn));
      if (c) { if (seen[c]) return c; seen[c] = 1; }
      await new Promise(ok => setTimeout(ok));
    }
    return Object.keys(seen).length === 1 ? Object.keys(seen)[0] : '';
  }

  // ------------------------------------------------------------ looking a code up
  const short = c => String(c).replace(/\D/g, '').replace(/^0+/, '');
  function mineWith(key) {
    const f = Food.foods().f, id = f['P' + key] && !f['P' + key].gone ? 'P' + key : Object.keys(f).find(i => !f[i].gone && f[i].code && short(f[i].code) === key);
    return id ? Object.assign({id: id}, f[id]) : null;
  }
  const OFF = 'https://world.openfoodfacts.org/api/v2/product/', FIELDS = 'code,product_name,product_name_nl,product_name_fr,product_name_en,brands,quantity,serving_size,serving_quantity,nutriments,categories_tags';
  // nutrient here: name there, from grams to our unit
  const MAP = {prot: ['proteins', 1], fat: ['fat', 1], sat: ['saturated-fat', 1], mono: ['monounsaturated-fat', 1], pufa: ['polyunsaturated-fat', 1], o3: ['omega-3-fat', 1], o6: ['omega-6-fat', 1], trans: ['trans-fat', 1], chol: ['cholesterol', 1e3], carb: ['carbohydrates', 1], sugar: ['sugars', 1], adds: ['added-sugars', 1], starch: ['starch', 1], poly: ['polyols', 1], fib: ['fiber', 1], caff: ['caffeine', 1e3],
    vita: ['vitamin-a', 1e6], b1: ['vitamin-b1', 1e3], b2: ['vitamin-b2', 1e3], b3: ['vitamin-pp', 1e3], b5: ['pantothenic-acid', 1e3], b6: ['vitamin-b6', 1e3], b12: ['vitamin-b12', 1e6], biot: ['biotin', 1e6], fol: ['vitamin-b9', 1e6], chol4: ['choline', 1e3], vitc: ['vitamin-c', 1e3], vitd: ['vitamin-d', 1e6], vite: ['vitamin-e', 1e3], vitk: ['vitamin-k', 1e6],
    ca: ['calcium', 1e3], cr: ['chromium', 1e6], cu: ['copper', 1e3], fl: ['fluoride', 1e6], io: ['iodine', 1e6], fe: ['iron', 1e3], mg: ['magnesium', 1e3], mn: ['manganese', 1e3], mo: ['molybdenum', 1e6], p: ['phosphorus', 1e3], k: ['potassium', 1e3], se: ['selenium', 1e6], zn: ['zinc', 1e3]};
  // EU labels leave fibre out of the carbs; this app counts it in. American ones have it in already, which the energy shows.
  function carbsWithFibre(v) {
    const {kcal, prot, fat, carb, fib} = v; if (carb === undefined || !(fib > 0)) return carb;
    if (kcal !== undefined && prot !== undefined && fat !== undefined && fib > 2.5) { const base = 4 * prot + 9 * fat + 2 * fib + 7 * (v.alc || 0), apart = Math.abs(kcal - base - 4 * carb), inside = Math.abs(kcal - base - 4 * Math.max(0, carb - fib)); if (carb >= fib && inside + 4 < apart) return carb; }
    return Math.round(Math.min(carb + fib, Math.max(carb, 100 - (prot || 0) - (fat || 0))) * 100) / 100;
  }
  function fromOFF(p, key) {
    const n = p.nutriments || {}, per = k => { const x = n[k + '_100g'], y = Number(x); return x === undefined || x === '' || !Number.isFinite(y) || y < 0 ? undefined : y; };
    const v = {}; Object.keys(MAP).forEach(k => { const x = per(MAP[k][0]); if (x !== undefined && x <= 100) v[k] = x * MAP[k][1]; });
    if (v.fol === undefined && per('folates') !== undefined) v.fol = per('folates') * 1e6;
    const kj = per('energy-kj') !== undefined ? per('energy-kj') : per('energy'), kc = per('energy-kcal'); if (kc !== undefined && kc <= 950) v.kcal = kc; else if (kj !== undefined && kj <= 4000) v.kcal = Math.round(kj / 4.184);
    const na = per('sodium'), salt = per('salt'); if (na !== undefined && na <= 40) v.na = na * 1000; else if (salt !== undefined && salt <= 100) v.na = salt * 400;
    if (per('alcohol') !== undefined && per('alcohol') <= 100) v.alc = per('alcohol') * .789;
    if (v.carb !== undefined) v.carb = carbsWithFibre(v);
    const name = String(p.product_name || p.product_name_en || p.product_name_nl || p.product_name_fr || '').trim().slice(0, 90), brand = String(p.brands || '').split(',')[0].trim().slice(0, 40);
    if (v.kcal === undefined && (v.prot === undefined || v.carb === undefined || v.fat === undefined)) return {empty: true, n: name, b: brand};
    if (v.kcal === undefined) v.kcal = Math.round(4 * v.prot + 4 * (v.carb - (v.fib || 0)) + 9 * v.fat + 2 * (v.fib || 0));
    const a = new Array(Nutri.N).fill(null); Object.keys(v).forEach(k => { if (Nutri.AT[k] !== undefined) a[Nutri.AT[k]] = Math.round(v[k] * 1e4) / 1e4; });
    const tags = (p.categories_tags || []).join(' '), g = Number(p.serving_quantity);
    return {id: 'P' + key, n: name || brand || 'Product ' + key, b: brand, q: String(p.quantity || '').slice(0, 20), v: Nutri.pack(a), c: /supplement/.test(tags) ? 'supp' : /en:beverages/.test(tags) ? 'drink' : '', p: g > 0 && g < 2000 ? 'portion=' + Math.round(g * 10) / 10 : ''};
  }
  async function online(key) {
    const url = OFF + key.padStart(key.length <= 8 ? 8 : 13, '0') + '.json?fields=' + FIELDS;
    for (let i = 0; ; i++) {
      try {
        const r = await fetch(url, {signal: AbortSignal.timeout(7000), credentials: 'omit', referrerPolicy: 'no-referrer'});
        if (r.status === 404) return null;
        if (!r.ok) throw new Error(r.status);
        const j = await r.json(); return j && j.product && j.status !== 0 ? fromOFF(j.product, key) : null;
      } catch (e) { if (i >= 1) throw e; await new Promise(ok => setTimeout(ok, 700)); }
    }
  }
  // {item} · {item: null, hint?, failed?}
  async function lookup(code) {
    const key = short(code), a = mineWith(key); if (a) return {item: a};
    try { const it = await Kit.ask({do: 'code', q: key}); if (it) return {item: it}; } catch (e) { /* the list is not on this device yet */ }
    try { const it = await online(key); if (it && !it.empty) return {item: it}; return {item: null, hint: it}; }
    catch (e) { return {item: null, failed: true}; }
  }
  // Something was found: hand it on, or ask how much.
  function hand(item, on) {
    if (on) on(item);
    else if (FoodUI.amount) FoodUI.amount({f: item, title: item.n});
    else { Kit.run(w => Kit.keep(w, item)); UI.toast(item.n + ' is in your foods'); }
  }

  // ------------------------------------------------------------ scanning
  FoodUI.scan = o => {
    o = o || {}; let base = 0, mode = 'cam', code = '', res = null, run = 0, warned = '', done = '';
    const p = {id: 's-scan', title: 'Scan a barcode', wide: true};
    p.html = () => {
      if (mode === 'cam') return view('bar', 'Hold the barcode inside the frame') +
        '<div class="s-type" data-k="type"><label for="s-code">Or type the number<input class="field" id="s-code" inputmode="numeric" autocomplete="off" maxlength="18" enterkeyhint="search"></label><button class="btn main" data-act="s-go">Look up</button></div>' +
        '<p class="err" id="s-err" data-k="err" role="alert"></p>' +
        '<div class="row" data-k="pics"><button class="btn" data-act="s-snap">Take a picture</button><button class="btn" data-act="s-choose">Choose a picture</button></div>' +
        '<button class="btn plain wide" data-k="lab" data-act="s-tolabel">Read a nutrition label instead</button>';
      if (mode === 'busy') return '<div class="s-wait" data-k="busy" role="status"><span class="s-spin" aria-hidden="true"></span><p class="s-code">' + esc(code || 'Reading the picture') + '</p><p class="sub">' + (code ? 'Looking it up' : 'Looking for a barcode') + '</p><button class="btn" data-act="s-again">Cancel</button></div>';
      const h = res.hint, name = h && (h.n || h.b);
      return '<div class="s-none" data-k="none" role="status"><p class="s-code">' + esc(code) + '</p><h3>' + (res.failed ? 'Could not check online' : name ? 'Found, but without its values' : 'Not found yet') + '</h3>' +
        '<p class="sub">' + (res.failed ? 'This barcode is not on your phone, and the online list did not answer. You can try again, or add it now.' : name ? esc(name) + ' is known, but nobody has added what is in it. Add it once and the next scan finds it.' : 'Add it once and the next scan of this pack finds it.') + '</p></div>' +
        '<button class="btn main wide" data-k="a" data-act="s-readnew">Read the label</button><button class="btn wide" data-k="b" data-act="s-fill">Fill it in</button>' +
        (res.failed ? '<button class="btn wide" data-k="c" data-act="s-retrycode">Try again</button>' : '') + '<button class="btn plain wide" data-k="d" data-act="s-again">Scan another</button>';
    };
    p.on = el => { acts(); if (mode !== 'cam') return; const box = el.querySelector('.s-view'); if (!running(box)) begin(box, watch); Kit.typing('s-code', () => { warned = ''; $('s-err').textContent = ''; }); };
    p.off = () => { run++; stop(); };
    const show = m => { mode = m; if (m !== 'cam') stop(); if (mine(p)) { Kit.swap(); if (m === 'cam') p.on($('sheet')); } };
    // Two equal readings, one after the other.
    function watch(v) {
      const box = v.closest('.s-view'), n = cam.n, since = performance.now(); let last = '', at = 0, turn = 0;
      const tick = async () => {
        if (n !== cam.n) return;
        if (!mine(p) || !box.isConnected) { stop(); return; }
        const r = framed(box, .08);
        if (r && v.readyState >= 2) {
          let c = '';
          try {
            const shot = cut(v, r, 1100); let d = await detect(shot); if (n !== cam.n) return;
            // The app's own reader: mostly straight, now and then a quarter turned for a barcode on its side.
            if (d === null) { turn = (turn + 1) % 6; d = turn === 3 ? appRead(cut(v, r, 900, 90), true) : appRead(shot, turn !== 0); }
            c = d;
          } catch (e) { /* a frame that could not be read */ }
          const now = performance.now();
          // Just done with this pack and it is still in view: leave it.
          if (c && c === done && now - since < 4000) c = '';
          if (c) { if (c === last && now - at < 1500) { got(c); return; } last = c; at = now; box.classList.add('hit'); }
          else if (now - at > 600) box.classList.remove('hit');
        }
        cam.timer = setTimeout(tick, 60);
      };
      tick();
    }
    async function got(c) {
      const n = ++run; code = c; buzz(40); show('busy');
      const r = await lookup(c); if (n !== run || !mine(p)) return; res = r;
      if (!r.item) { show('none'); return; }
      buzz(20);
      if (o.on) { leave(base); o.on(r.item); }
      // Stays underneath the amount panel, ready for the next pack.
      else { done = c; mode = 'cam'; hand(r.item); }
    }
    async function still(blob) {
      const n = ++run; code = ''; show('busy');
      let c = ''; try { c = await fromPicture(await decode(blob)); } catch (e) { /* not a picture */ }
      if (n !== run || !mine(p)) return;
      if (c) return got(c);
      show('cam'); const e = $('s-err'); if (e) e.textContent = 'No barcode could be read in that picture. Try closer and sharper, or type the number.';
    }
    const added = id => { const f = id && Food.food(id); leave(base); if (f) hand(Object.assign({id: id}, f), o.on); };
    function typedGo() {
      const c = $('s-code').value.replace(/[\s.-]/g, ''), e = $('s-err');
      if (!/^\d{6,14}$/.test(c)) { e.textContent = 'Type the digits under the stripes, usually 8 or 13 of them.'; $('s-code').focus(); return; }
      if (!Parse.okCode(c.length === 14 ? c.slice(1) : c) && warned !== c) { warned = c; e.textContent = 'One digit seems wrong. Check the number, or press Look up again to use it anyway.'; return; }
      done = ''; got(c);
    }
    const acts = () => Object.assign(UI.acts, {
      's-go': typedGo, 's-snap': () => pick(true, still), 's-choose': () => pick(false, still),
      's-again': () => { run++; done = ''; show('cam'); },
      's-retrycode': () => got(code),
      's-tolabel': () => { stop(); FoodUI.label({make: true, on: added}); },
      's-readnew': () => { const h = res.hint || {}; FoodUI.label({make: true, code: short(code), name: h.n, brand: h.b, on: added}); },
      's-fill': () => { const h = res.hint || {}; if (FoodUI.newFood) FoodUI.newFood({code: short(code), name: h.n || '', brand: h.b || '', values: {}, on: added}); else UI.toast('Adding your own foods is not ready yet'); }
    });
    base = start(p);
  };

  // ------------------------------------------------------------ preparing a picture of a table
  function grey(c) { const d = pixels(c).data, g = new Uint8ClampedArray(c.width * c.height); for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; return g; }
  function paint(g, w, h) { const c = canvas(w, h), img = ctx(c).createImageData(w, h); for (let i = 0, j = 0; j < g.length; i += 4, j++) { img.data[i] = img.data[i + 1] = img.data[i + 2] = g[j]; img.data[i + 3] = 255; } ctx(c).putImageData(img, 0, 0); return c; }
  // Mean of a square around every pixel.
  function means(g, w, h, r) {
    const S = new Float64Array((w + 1) * (h + 1)), out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += g[y * w + x]; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + row; } }
    for (let y = 0; y < h; y++) { const a = Math.max(0, y - r), b = Math.min(h, y + r + 1); for (let x = 0; x < w; x++) { const l = Math.max(0, x - r), q = Math.min(w, x + r + 1); out[y * w + x] = (S[b * (w + 1) + q] - S[a * (w + 1) + q] - S[b * (w + 1) + l] + S[a * (w + 1) + l]) / ((b - a) * (q - l)); } }
    return out;
  }
  function stretch(g) {
    const H = new Int32Array(256); for (let i = 0; i < g.length; i += 3) H[g[i]]++;
    const n = Math.ceil(g.length / 3); let lo = 0, hi = 255, s = 0; while (lo < 254 && (s += H[lo]) < n * .01) lo++; s = 0; while (hi > lo + 1 && (s += H[hi]) < n * .02) hi--;
    const k = 255 / Math.max(30, hi - lo); for (let i = 0; i < g.length; i++) g[i] = (g[i] - lo) * k; return g;
  }
  // The angle at which the lines of text are most level.
  function tilt(c) {
    const s = cut(c, null, 520), w = s.width, h = s.height, g = grey(s), m = means(g, w, h, 10), pts = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (g[y * w + x] < m[y * w + x] - 18) pts.push(x - w / 2, y - h / 2);
    if (pts.length < 200) return 0;
    const at = a => { const t = Math.tan(a * Math.PI / 180), rows = new Float64Array(h * 2); for (let i = 0; i < pts.length; i += 2) { const y = Math.round(pts[i + 1] - pts[i] * t) + h; if (y >= 0 && y < rows.length) rows[y]++; } let v = 0; for (let i = 0; i < rows.length; i++) v += rows[i] * rows[i]; return v; };
    let best = 0, top = at(0); const zero = top;
    for (let a = -12; a <= 12; a += 1) { const v = at(a); if (v > top) { top = v; best = a; } }
    const mid = best; for (const d of [-.6, -.3, .3, .6]) { const v = at(mid + d); if (v > top) { top = v; best = mid + d; } }
    return top > zero * 1.04 ? best : 0;
  }
  // The borders of the table, edges and specks are not letters, and borders in particular stop the reader from seeing whole rows.
  // Every patch of ink is looked at: long thin ones, large open ones (a grid) and tiny ones are marked as rubbish (1).
  function rubbish(bin, w, h) {
    const out = new Uint8Array(w * h), seen = new Uint8Array(w * h), stack = new Int32Array(w * h), list = new Int32Array(w * h), small = Math.max(9, Math.round(w * h / 160000));
    for (let s = 0; s < w * h; s++) {
      if (bin[s] || seen[s]) continue;
      let top = 0, n = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; stack[top++] = s; seen[s] = 1;
      while (top) {
        const i = stack[--top], x = i % w, y = (i - x) / w; list[n++] = i; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= w || b >= h) continue; const j = b * w + a; if (!bin[j] && !seen[j]) { seen[j] = 1; stack[top++] = j; } }
      }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1, open = n < bw * bh * .2;
      if (n <= small || (bw > w / 9 && (bh < 14 || open || bw > bh * 25)) || (bh > h / 9 && (bw < 14 || open || bh > bw * 12)) || bw > w * .6 || bh > h * .5) for (let k = 0; k < n; k++) out[list[k]] = 1;
    }
    return out;
  }
  // img: any picture. Gives {a, b}: two ways of preparing it, the second only worked out when asked.
  function prepare(img) {
    const long = Math.max(img.width, img.height), target = long < 1700 ? 1900 : Math.min(long, 2200), first = cut(img, null, target, 0, true), turn = tilt(first), c = turn ? cut(img, null, target, -turn, true) : first;
    const w = c.width, h = c.height, g = grey(c);
    // White print on a dark pack is turned around.
    const rough = means(g, w, h, Math.round(Math.max(w, h) / 36)); let dark = 0, light = 0, sum = 0; for (let i = 0; i < g.length; i += 7) { const d = g[i] - rough[i]; sum += g[i]; if (d < -28) dark++; else if (d > 28) light++; }
    const turned = sum / Math.ceil(g.length / 7) < 115 && light > dark; if (turned) for (let i = 0; i < g.length; i++) g[i] = 255 - g[i];
    // Even out shadows: every pixel against what is around it.
    const bg = turned ? means(g, w, h, Math.round(Math.max(w, h) / 36)) : rough, flat = new Uint8ClampedArray(g.length); for (let i = 0; i < g.length; i++) flat[i] = 235 * g[i] / Math.max(40, bg[i]);
    stretch(flat);
    // A grainy picture is smoothed first: every grain would be taken for a speck of ink.
    let rough2 = 0, count = 0; for (let i = 0; i + 1 < flat.length; i += 11) if (flat[i] > 190) { rough2 += Math.abs(flat[i] - flat[i + 1]); count++; }
    if (count && rough2 / count > 5) { const m = means(flat, w, h, rough2 / count > 11 ? 2 : 1); for (let i = 0; i < flat.length; i++) flat[i] = m[i]; stretch(flat); }
    // Black and white, each pixel against its surroundings; then what is not writing is found.
    const soft = means(flat, w, h, 1), around = means(flat, w, h, Math.max(14, Math.round(Math.max(w, h) / 70))), bin = new Uint8ClampedArray(g.length);
    for (let i = 0; i < g.length; i++) bin[i] = soft[i] < around[i] - Math.max(16, around[i] * .12) ? 0 : 255;
    const junk = rubbish(bin, w, h);
    // The writing that is left, and the box around it.
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!bin[i] && !junk[i]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    if (x1 <= x0 || y1 <= y0) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; }
    const box = {x: Math.max(0, x0 - 30), y: Math.max(0, y0 - 30)}; box.w = Math.min(w, x1 + 31) - box.x; box.h = Math.min(h, y1 + 31) - box.y;
    // Only the writing and the soft rim around it stays: grain, shadows and the background are wiped, which also reads faster.
    const near = new Uint8Array(g.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!bin[i] && !junk[i]) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const j = i + dy * w + dx; if (j >= 0 && j < near.length) near[j] = 1; } }
    const clean = src => { const o = new Uint8ClampedArray(g.length); for (let i = 0; i < o.length; i++) o[i] = near[i] && !junk[i] ? src[i] : 255; return o; };
    const out = (px, k) => cut(paint(px, w, h), box, Math.max(box.w, box.h) * k, 0, true);
    return {turn: turn, a: k => out(clean(flat), k || 1), b: k => out(clean(bin), k || 1)};
  }

  // ------------------------------------------------------------ the reader (Tesseract, in ocr/, nothing leaves the device)
  const ocr = {w: null, langs: '', loading: null, idle: 0, note: () => {}};
  const here = f => new URL('ocr/' + f, location.href).href;
  const script = () => (window.Tesseract ? Promise.resolve() : new Promise((ok, bad) => { const s = document.createElement('script'); s.src = 'ocr/tesseract.min.js'; s.onload = ok; s.onerror = () => { s.remove(); bad(new Error('reader')); }; document.head.appendChild(s); }));
  const SIMD = () => WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  // Kept for when there is no network. The language files keep themselves (IndexedDB).
  async function keepFiles(core) { try { const c = await caches.open('foodlist-1'); for (const f of ['tesseract.min.js', 'worker.min.js', core]) if (!(await c.match(here(f)))) await c.add(here(f)); } catch (e) { /* stays online only */ } }
  function drop() { clearTimeout(ocr.idle); const w = ocr.w; ocr.w = null; ocr.loading = null; ocr.langs = ''; if (w) w.terminate().catch(() => {}); }
  async function reader(langs) {
    clearTimeout(ocr.idle);
    if (ocr.loading && ocr.langs === langs) return ocr.loading;
    drop(); ocr.langs = langs;
    const job = ocr.loading = (async () => {
      await script();
      const core = SIMD() ? 'tesseract-core-simd-lstm.wasm.js' : 'tesseract-core-lstm.wasm.js';
      let fail; const failed = new Promise((ok, bad) => { fail = bad; setTimeout(() => bad(new Error('slow')), 120000); });
      // The exact core file is named, or the library would ask for one that is not there.
      const w = await Promise.race([Tesseract.createWorker(langs.split('+'), 1, {workerPath: here('worker.min.js'), corePath: here(core), langPath: here('').replace(/\/$/, ''), workerBlobURL: false, gzip: true, logger: m => ocr.note(m), errorHandler: e => fail(new Error(String(e)))}), failed]);
      await w.setParameters({user_defined_dpi: '300'});
      if (ocr.loading !== job) { w.terminate(); throw new Error('stopped'); }
      ocr.w = w; keepFiles(core); return w;
    })();
    job.catch(() => { if (ocr.loading === job) { ocr.loading = null; ocr.langs = ''; } });
    return job;
  }
  const rest = () => { clearTimeout(ocr.idle); ocr.idle = setTimeout(drop, 150000); };

  // ------------------------------------------------------------ do the values make sense?
  const MAIN = ['kcal', 'fat', 'carb', 'prot'], SHOWN = ['kcal', 'fat', 'sat', 'carb', 'sugar', 'fib', 'prot', 'salt'];
  const num = x => typeof x === 'number' && Number.isFinite(x);
  // v: as printed on the label (carbs may leave fibre out), salt in g. Gives {key: why}.
  function doubts(v) {
    const out = {}, say = (l, why) => l.forEach(k => { out[k] = out[k] || why; });
    SHOWN.forEach(k => { if (num(v[k]) && k !== 'kcal' && v[k] > 100) say([k], 'More than 100 g in 100 g'); });
    if (v.kcal > 902) say(['kcal'], 'Too high');
    if (num(v.sat) && num(v.fat) && v.sat > v.fat + .05) say(['sat', 'fat'], 'Saturated is more than the fat');
    if (num(v.sugar) && num(v.carb) && v.sugar > v.carb + .05) say(['sugar', 'carb'], 'Sugars are more than the carbs');
    if (v.fib > 45) say(['fib'], 'Unusually much'); if (v.salt > 12) say(['salt'], 'Unusually much');
    if (['fat', 'carb', 'prot', 'fib', 'salt'].reduce((a, k) => a + (v[k] || 0), 0) > 101) say(['fat', 'carb', 'prot'], 'Adds up to more than 100 g');
    if (MAIN.every(k => num(v[k]))) {
      const base = 4 * v.prot + 9 * v.fat + 2 * (v.fib || 0) + 7 * (v.alc || 0), room = Math.max(15, v.kcal * .12) + 2.4 * (v.poly || 0);
      if (Math.abs(v.kcal - base - 4 * v.carb) > room && Math.abs(v.kcal - base - 4 * Math.max(0, v.carb - (v.fib || 0))) > room) say(['kcal', 'fat', 'carb', 'prot'], 'Energy does not fit fat, carbs and protein');
    }
    return out;
  }
  const penalty = v => Object.keys(doubts(v)).length * 3 + MAIN.filter(k => !num(v[k])).length * 5 + SHOWN.filter(k => !num(v[k])).length;
  // Every value on a pack has its unit, so a lone number ending in 9 is nearly always a 'g' read as a 9: '119' is '11 g'.
  const unglue = text => text.split('\n').map(l => {
    // Energy: kJ that does not go with the kcal before it belongs to another column.
    if (/kcal|k[jd]\b|energ|brennwert|l[ưu][ợo]ng|\bRI\b/i.test(l)) return l.replace(/^(\D*?(\d+) ?kcal)(.*)$/i, (m, a, kc, rest) => { const kj = /(\d+) ?kj/i.exec(rest); return kj && Math.abs(kj[1] / 4.184 - kc) > .2 * kc + 10 ? a : m; });
    return l.replace(/(\d[.,]\d)[89](?![\d.,]| ?(?:g\b|mg|µg|%|ml))/g, '$1 g').replace(/(^|[^\d.,])(\d+(?:[.,]\d+)?)9(?![\d.,]| ?(?:g\b|mg|µg|%|ml))/g, '$1$2 g').replace(/(\d) ?q\b/g, '$1 g');
  }).join('\n');
  // The reader finds words; the rows of the table are put together here from where they stand. That survives wide gaps and borders.
  function rows(data) {
    const words = []; (data.blocks || []).forEach(b => b.paragraphs.forEach(p => p.lines.forEach(l => l.words.forEach(w => { if (w.confidence > 15 && /[\p{L}\p{N}]/u.test(w.text)) words.push({t: w.text, x: w.bbox.x0, y: (w.bbox.y0 + w.bbox.y1) / 2, h: w.bbox.y1 - w.bbox.y0}); }))));
    if (!words.length) return data.text || '';
    const tall = words.map(w => w.h).sort((a, b) => a - b)[words.length >> 1], out = [];
    words.sort((a, b) => a.y - b.y).forEach(w => { const r = out[out.length - 1]; if (r && Math.abs(w.y - r.y) < tall * .6) { r.w.push(w); r.y += (w.y - r.y) / r.w.length; } else out.push({y: w.y, w: [w]}); });
    return out.map(r => r.w.sort((a, b) => a.x - b.x).map(w => w.t).join(' ')).join('\n');
  }
  // Parse.label gives per 100 with sodium in mg; the form shows salt, as packs do.
  function printed(text) {
    const x = Parse.label(text), v = {};
    // A running sentence breaks lines anywhere: cut it at the commas instead and fill what was missed.
    if ((text.match(/[,;] (?=\p{L})/gu) || []).length > 2) { const y = Parse.label(text.replace(/\n/g, ' ').replace(/[,;] (?=\p{L})/gu, '\n')); Object.keys(y).forEach(k => { if (x[k] === undefined) x[k] = y[k]; }); } Object.keys(x).forEach(k => { if (Nutri.AT[k] !== undefined && num(x[k])) v[k] = x[k]; }); if (num(v.na)) { v.salt = Math.round(v.na / 4) / 100; delete v.na; } 
    // A second column headed by a weight alone ('per 100 g    30 g') is one portion.
    let portion = x.portion; if (!portion) { const m = /100 ?(?:g|ml)\b[^\n\d]{0,14}?(\d{1,3}(?:[.,]\d)?) ?(?:g|ml)\b/i.exec(text); if (m) { const n = Number(m[1].replace(',', '.')); if (n >= 5 && n !== 100) portion = n; } }
    return {v: v, ml: !!x.ml, portion: portion};
  }
  // Usual slips of a reader: a lost comma, a 'g' read as a 9. Only tried where something does not fit, and the change
  // that leaves the energy closest to fat, carbs and protein wins.
  const off = v => (MAIN.every(k => num(v[k])) ? Math.abs(v.kcal - 4 * v.prot - 4 * v.carb - 9 * v.fat - 2 * (v.fib || 0)) / Math.max(40, v.kcal) : 0);
  const cost = v => penalty(v) + 4 * off(v);
  function repair(v) {
    const touched = {};
    for (let round = 0; round < 4; round++) {
      const keys = Object.keys(doubts(v)); if (!keys.length) break;
      let best = null, low = cost(v) - .5;
      keys.forEach(k => {
        if (!num(v[k])) return; const s = String(v[k]), tries = [v[k] / 10];
        if (/9$/.test(s) && s.length > 1) tries.push(Number(s.slice(0, -1)));
        if (k === 'kcal') tries.push(v[k] * 10);
        tries.forEach(t => { if (!num(t)) return; const x = Object.assign({}, v); x[k] = Math.round(t * 100) / 100; const c = cost(x) + .3; if (c < low) { low = c; best = [k, x[k]]; } });
      });
      if (!best) break; v[best[0]] = best[1]; touched[best[0]] = 'Changed to make it fit, please check';
    }
    return touched;
  }
  // Which numbers could be a lost comma without the sums noticing: a whole number where a tenth would be normal.
  // Several readings of the same label: for every value the one most of them saw, and among equals the one that fits.
  function agree(passes) {
    const v = {}, mark = {}, seen = {};
    passes.forEach(p => Object.keys(p.v).forEach(k => { (seen[k] = seen[k] || []).push(p.v[k]); }));
    const count = (k, x) => seen[k].filter(y => y === x).length;
    Object.keys(seen).forEach(k => { v[k] = seen[k].slice().sort((a, b) => count(k, b) - count(k, a))[0]; });
    for (let round = 0; round < 2; round++) Object.keys(seen).forEach(k => {
      let low = penalty(v);
      seen[k].forEach(x => { const y = Object.assign({}, v); y[k] = x; const p = penalty(y); if (p < low || (p === low && count(k, x) > count(k, v[k]))) { low = p; v[k] = x; } });
    });
    SHOWN.forEach(k => { if (num(v[k]) && passes.length > 1 && (count(k, v[k]) < 2 || seen[k].some(x => x !== v[k] && count(k, x) >= count(k, v[k])))) mark[k] = 'Read two ways, please check'; });
    return {v: v, mark: mark};
  }
  // img → {v, ml, portion, mark, text}. step(part, words)
  async function readPicture(img, langs, step, alive) {
    let pass = 0; const passes = [], HOW = [['a', .8, '11'], ['b', .8, '11'], ['a', 1, '11']];
    const words = () => (pass ? 'Checking the numbers' : 'Reading the label');
    ocr.note = m => { if (m.status === 'recognizing text') step(.3 + (pass + m.progress) * .23, words()); else step(Math.min(.28, .04 + (m.progress || 0) * .1 + (/language/.test(m.status) ? .1 : /api/.test(m.status) ? .18 : 0)), 'Getting the reader ready'); };
    step(.02, 'Getting the reader ready');
    const t0 = performance.now(), pre = prepare(img), t1 = performance.now(), w = await reader(langs), times = [Math.round(t1 - t0), Math.round(performance.now() - t1)];
    let out;
    for (pass = 0; pass < HOW.length; pass++) {
      if (!alive()) return null;
      step(.3 + pass * .23, words());
      await w.setParameters({tessedit_pageseg_mode: HOW[pass][2]});
      const {data} = await w.recognize(pre[HOW[pass][0]](HOW[pass][1]), {}, {text: true, blocks: true});
      times.push(Math.round(performance.now() - t1));
      const text = unglue(rows(data)), r = printed(text); r.text = text; passes.push(r);
      out = agree(passes);
      // On a slow phone or a bad picture: not a third time.
      if (pass && performance.now() - t1 > 25000) break;
      // Two readings that say the same, with everything there and fitting, are enough.
      if (pass && SHOWN.filter(k => k !== 'fib').every(k => num(out.v[k])) && !Object.keys(out.mark).length && !Object.keys(doubts(out.v)).length) break;
    }
    rest();
    const v = out.v, mark = out.mark, first = k => (passes.find(p => p[k]) || {})[k];
    Object.assign(mark, repair(v));
    return {v: v, ml: passes.filter(p => p.ml).length > passes.length / 2, portion: first('portion'), mark: mark, times: times, text: passes.map(x => x.text).join('\n----\n')};
  }

  // ------------------------------------------------------------ reading a label
  const LANGS = [['nld+fra+deu+eng', 'NL · FR · DE · EN'], ['vie+eng', 'Vietnamese']];
  const langOf = () => { try { const l = localStorage.getItem('s-lang'); return LANGS.some(x => x[0] === l) ? l : LANGS[0][0]; } catch (e) { return LANGS[0][0]; } };
  const ROWS = [['kcal', 'Energy', 'kcal'], ['fat', 'Fat', 'g'], ['sat', 'of which saturated', 'g'], ['carb', 'Carbs', 'g'], ['sugar', 'of which sugars', 'g'], ['fib', 'Fibre', 'g'], ['prot', 'Protein', 'g'], ['salt', 'Salt', 'g']];
  const text = x => (num(x) ? String(Math.round(x * 100) / 100) : '');
  const toNum = s => { const t = String(s === undefined ? '' : s).trim().replace(',', '.').replace(/^<\s*/, ''); return t === '' ? undefined : /^\d+(\.\d*)?$|^\.\d+$/.test(t) ? Number(t) : NaN; };
  FoodUI.label = o => {
    o = o || {}; const make = o.make || !o.on; let base = 0, mode = 'start', run = 0, url = '', got = null, lang = langOf(), problem = '', step = [0, ''], typed = {}, big = false;
    const p = {id: 's-label', title: 'Read a label', wide: true};
    const photo = () => (url ? '<button class="s-photo' + (big ? ' big' : '') + '" data-k="photo" data-act="s-zoom" aria-pressed="' + big + '" aria-label="Your photo. Tap to make it larger or smaller"><img src="' + url + '" alt="Your photo of the label"></button>' : '');
    p.html = () => {
      if (mode === 'start') return view('lab', 'Fill the frame with the table, flat and sharp') +
        '<div class="s-shoot" data-k="shoot"><button class="btn" data-act="s-pickl">Choose a picture</button><button class="s-shutter" data-act="s-shutter" aria-label="Take the photo" disabled></button><button class="btn" data-act="s-camapp">Phone camera</button></div>' +
        (problem ? '<p class="err" data-k="err" role="alert">' + esc(problem) + '</p>' : '') +
        '<p class="s-cap" data-k="cap">Language on the pack</p><div data-k="lang">' + Kit.seg(LANGS, 's-lang', lang, 'Language on the pack') + '</div>' +
        '<button class="btn plain wide" data-k="paste" data-act="s-pastemode">Paste the text instead</button>';
      if (mode === 'paste') return '<label class="lab" data-k="pl" for="s-text">Text of the nutrition table<textarea class="field s-area" id="s-text" rows="9" placeholder="Energy 1500 kJ / 360 kcal&#10;Fat 12 g"></textarea></label><p class="err" id="s-err" data-k="err" role="alert"></p><button class="btn main wide" data-k="use" data-act="s-paste">Read this text</button><button class="btn plain wide" data-k="back" data-act="s-redo">Use a photo</button>';
      if (mode === 'read') return photo() + '<div class="s-wait" data-k="wait" role="status"><p id="s-step">' + esc(step[1]) + '</p><div class="s-prog" role="progressbar" aria-label="Reading the label" aria-valuemin="0" aria-valuemax="100"><i id="s-fill"></i></div><p class="sub">The photo stays on this device.</p><button class="btn" data-act="s-redo">Cancel</button></div>';
      return '<div class="s-check' + (url ? '' : ' nophoto') + '" data-k="check">' + photo() + '<div class="s-values">' + Kit.seg([['g', 'Per 100 g'], ['ml', 'Per 100 ml']], 's-unit', got.ml ? 'ml' : 'g', 'The values are per') +
        ROWS.map(r => '<label class="s-val' + (/^of/.test(r[1]) ? ' of' : '') + '" data-k="' + r[0] + '"><span>' + r[1] + '<small id="s-why-' + r[0] + '"></small></span><input class="field" id="s-v-' + r[0] + '" inputmode="decimal" autocomplete="off" value="' + esc(typed[r[0]] || '') + '"><em>' + r[2] + '</em></label>').join('') +
        '<label class="s-val" data-k="portion"><span>One portion<small class="hintline">If the pack says so</small></span><input class="field" id="s-v-portion" inputmode="decimal" autocomplete="off" value="' + esc(typed.portion || '') + '"><em>' + (got.ml ? 'ml' : 'g') + '</em></label>' +
        '<p class="help" data-k="note" id="s-note"></p></div></div>' +
        '<div class="s-foot" data-k="foot"><p id="s-sum" role="status"></p><button class="btn main wide" data-act="s-use">Use these values</button></div><button class="btn plain wide" data-k="redo" data-act="s-redo">Take another photo</button>';
    };
    p.on = el => {
      acts();
      if (mode === 'start') { const b = el.querySelector('.s-view'), s = el.querySelector('.s-shutter'); s.disabled = !running(b); if (s.disabled) begin(b, () => { s.disabled = false; }); }
      if (mode === 'read') progress();
      if (mode === 'check') { ROWS.concat([['portion']]).forEach(r => { const i = $('s-v-' + r[0]); if (i !== document.activeElement) i.value = typed[r[0]] || ''; Kit.typing('s-v-' + r[0], x => { typed[r[0]] = x; delete got.mark[r[0]]; checkUp(); }); }); checkUp(); }
    };
    p.off = () => { run++; stop(); };
    const show = m => { mode = m; if (m !== 'start') stop(); if (mine(p)) { Kit.swap(); $('sheet').scrollTop = 0; } };
    function progress() { const f = $('s-fill'), t = $('s-step'); if (!f) return; f.style.transform = 'scaleX(' + Math.max(.02, step[0]) + ')'; f.parentNode.setAttribute('aria-valuenow', String(Math.round(step[0] * 100))); if (t.textContent !== step[1]) t.textContent = step[1]; }
    const values = () => { const v = Object.assign({}, got.v); ROWS.forEach(r => { const x = toNum(typed[r[0]]); if (x === undefined) delete v[r[0]]; else v[r[0]] = x; }); return v; };
    function checkUp() {
      const v = values(), bad = ROWS.filter(r => Number.isNaN(v[r[0]])).map(r => r[0]); bad.forEach(k => delete v[k]);
      const d = doubts(v); let n = 0;
      ROWS.forEach(r => {
        const k = r[0], w = $('s-why-' + k); if (!w) return;
        const why = bad.includes(k) ? 'Not a number' : d[k] || (num(v[k]) ? got.mark[k] : MAIN.includes(k) ? 'Not read, type it in' : '');
        w.textContent = why || ''; w.closest('.s-val').classList.toggle('doubt', !!why); if (why) n++; $('s-v-' + k).setAttribute('aria-invalid', why ? 'true' : 'false');
      });
      const sum = $('s-sum'); sum.textContent = n ? 'Compare the marked ' + (n === 1 ? 'value' : 'values') + ' with the pack.' : 'Everything adds up. A quick look is still wise.'; sum.classList.toggle('doubt', !!n);
      $('s-note').textContent = num(v.fib) && v.fib > 0 && num(v.carb) && carbsWithFibre(v) !== v.carb ? 'This app counts fibre as part of carbs, so carbs are saved as ' + text(carbsWithFibre(v)) + ' g.' : '';
    }
    function filled(r) { got = r; typed = {}; SHOWN.forEach(k => { typed[k] = text(r.v[k]); }); typed.portion = text(r.portion); problem = ''; show('check'); }
    const forget = () => { if (url) URL.revokeObjectURL(url); url = ''; };
    async function read(blob) {
      const n = ++run; step = [.02, 'Getting the reader ready']; big = false;
      try {
        const img = await decode(blob); if (n !== run) return;
        const small = await toBlob(cut(img, null, 1100), .8); if (n !== run) return; forget(); url = URL.createObjectURL(small); show('read');
        await new Promise(ok => setTimeout(ok, 40));
        const r = await readPicture(img, lang, (a, t) => { if (n === run) { step = [Math.max(step[0], a), t]; progress(); } }, () => n === run && mine(p));
        if (n !== run || !r || !mine(p)) return;
        if (!SHOWN.some(k => num(r.v[k]))) { problem = 'No values could be read. Get closer, keep the pack flat and avoid glare, so that the table fills the frame.'; buzz([30, 60, 30]); show('start'); return; }
        buzz(40); filled(r);
      } catch (e) {
        if (n !== run) return; drop();
        problem = !navigator.onLine ? 'The reader is not on this device yet for this language. Connect to the internet once, then it works without.' : 'The label could not be read this time. Try again, or paste the text.';
        show('start');
      }
    }
    function use() {
      const v = values(); if (ROWS.some(r => Number.isNaN(v[r[0]]))) { UI.toast('Some values are not numbers.'); return; }
      if (!SHOWN.some(k => num(v[k]))) { UI.toast('Fill in at least one value.'); return; }
      const out = {}; Object.keys(v).forEach(k => { if (num(v[k]) && k !== 'salt') out[k] = v[k]; });
      if (num(v.salt)) out.na = Math.round(v.salt * 400);
      if (num(out.carb)) out.carb = carbsWithFibre(v);
      if (!num(out.kcal) && num(v.fat) && num(v.carb) && num(v.prot)) out.kcal = Math.round(4 * v.prot + 4 * v.carb + 9 * v.fat + 2 * (v.fib || 0));
      const portion = toNum(typed.portion), res = {values: out, portion: portion > 0 ? portion : undefined, ml: !!got.ml};
      if (!make) { leave(base); o.on(res); return; }
      if (!FoodUI.newFood) { UI.toast('Adding your own foods is not ready yet'); return; }
      FoodUI.newFood({name: o.name || '', brand: o.brand || '', code: o.code, values: out, portion: res.portion, ml: res.ml, on: id => { leave(base); if (o.on) o.on(id); }});
    }
    const acts = () => Object.assign(UI.acts, {
      's-lang': b => { lang = b.dataset.v; try { localStorage.setItem('s-lang', lang); } catch (e) { /* this time only */ } b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); },
      's-shutter': () => { const box = $('sheet').querySelector('.s-view'), r = box && framed(box, .04); if (!r) return; buzz(15); const c = cut(cam.video, r, 2400); stop(); c.toBlob(b => { if (b) read(b); }, 'image/jpeg', .95); },
      's-pickl': () => pick(false, read), 's-camapp': () => pick(true, read),
      's-redo': () => { run++; problem = ''; show('start'); if (mine(p)) p.on($('sheet')); },
      's-pastemode': () => { show('paste'); $('s-text').focus(); },
      's-paste': () => { const r = printed($('s-text').value); if (!SHOWN.some(k => num(r.v[k]))) { $('s-err').textContent = 'No values were found in that text.'; return; } forget(); r.mark = repair(r.v); filled(r); },
      's-zoom': b => { big = !big; b.classList.toggle('big', big); b.setAttribute('aria-pressed', String(big)); },
      's-unit': b => { got.ml = b.dataset.v === 'ml'; Kit.swap(); p.on($('sheet')); },
      's-use': use
    });
    base = start(p);
  };
  // For tests, and for anyone who has a picture already.
  FoodUI.readLabel = (img, langs) => readPicture(img, langs || LANGS[0][0], () => {}, () => true);
  FoodUI.readBarcode = fromPicture; FoodUI.lookupCode = lookup;

  // ------------------------------------------------------------ photos for notes and the body log
  const small = async (blob, max) => toBlob(cut(await decode(blob), null, max || 1280), .8);
  const urls = {};
  FoodUI.savePhoto = async blob => {
    const img = await decode(blob), fits = blob.type === 'image/jpeg' && Math.max(img.width, img.height) <= 1280, b = fits ? blob : await toBlob(cut(img, null, 1280), .8), id = Food.id('');
    await Store.put('photo-' + id, b); return id;
  };
  // A blob: address, or '' when the picture is nowhere to be found.
  FoodUI.photoUrl = id => urls[id] || (urls[id] = (async () => {
    let b = await Store.get('photo-' + id);
    if (!b && window.FoodSync && FoodSync.photo) b = await FoodSync.photo(id);
    if (!b) { delete urls[id]; return ''; }
    return URL.createObjectURL(b);
  })().catch(() => { delete urls[id]; return ''; }));
  // The picture itself stays until syncing tidies it away, so that Undo can bring it back.
  FoodUI.deletePhoto = async id => { if (!window.FoodSync) await Store.del('photo-' + id); };

  // on(blob): a JPEG of at most max pixels on the long side.
  FoodUI.shoot = o => {
    o = o || {}; let base = 0, mode = 'cam', blob = null, url = '';
    const p = {id: 's-shoot', title: 'Take a photo', wide: true};
    p.html = () => (mode === 'cam' ? view('pho', '') + '<div class="s-shoot" data-k="shoot"><button class="btn" data-act="s-pickp">Choose a picture</button><button class="s-shutter" data-act="s-snapp" aria-label="Take the photo" disabled></button><button class="btn" data-act="s-camp">Phone camera</button></div>'
      : '<div class="s-shown" data-k="shown"><img src="' + url + '" alt="The photo you took"></div><button class="btn main wide" data-k="use" data-act="s-usep">Use this photo</button><button class="btn wide" data-k="again" data-act="s-againp">Take it again</button>');
    p.on = el => { acts(); if (mode !== 'cam') return; const b = el.querySelector('.s-view'), s = el.querySelector('.s-shutter'); s.disabled = !running(b); if (s.disabled) begin(b, () => { s.disabled = false; }); };
    p.off = stop;
    const have = async b => { try { blob = await small(b, o.max); } catch (e) { UI.toast('That picture could not be opened.'); return; } if (!mine(p)) return; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(blob); mode = 'done'; stop(); Kit.swap(); };
    const acts = () => Object.assign(UI.acts, {
      's-snapp': () => { const v = cam.video; if (!v || !v.videoWidth) return; buzz(15); cut(v, null, 2400).toBlob(b => { if (b) have(b); }, 'image/jpeg', .95); },
      's-pickp': () => pick(false, have), 's-camp': () => pick(true, have),
      's-againp': () => { mode = 'cam'; Kit.swap(); p.on($('sheet')); },
      's-usep': () => { const b = blob; leave(base); if (o.on) o.on(b); }
    });
    base = start(p);
  };
})();
