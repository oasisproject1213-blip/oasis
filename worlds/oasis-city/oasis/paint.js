/* =====================================================================================
   OASIS CITY · paint shop: body colour, finish, underglow and rims for every car and bike you own. What you choose is kept
   per vehicle with your O-Account, shows on the car wherever it stands, and friends in the city see it too.
   Loaded after homes.js, before players.js. Opens from Settings (PAINT SHOP), the garage and the Vehicles page of a home.
   EXPAND: another finish = one more row in FIN.
   API: C.paint.of(i) the look of car i or null; C.paint.on(model, look) puts it on; C.paint.clean(x) checks data from outside.
   ===================================================================================== */
(function () {
  'use strict';
  var C = window.OC; if (!C || typeof mkc === 'undefined') return;
  //           name        roughness metal clearcoat its roughness
  var FIN = [['Gloss', 0.32, 0.15, 1, 0.04], ['Metallic', 0.34, 0.72, 1, 0.05], ['Satin', 0.46, 0.35, 0.25, 0.4], ['Matte', 0.82, 0.05, 0, 0.8], ['Chrome', 0.07, 1, 1, 0.02]];
  var BODY = ['#d9142b', '#ff5a1f', '#ffc400', '#8fd400', '#0f9d58', '#00b3a4', '#1386ff', '#1b2a8f', '#6a2bd9', '#ff2bd6', '#ff9ec7', '#f3f1ea', '#a9b0ba', '#4c525c', '#101216', '#6b3f22'];
  var GLOW = ['', '#00e5ff', '#ff2bd6', '#7a5cff', '#00ff9c', '#ffe14a', '#ff3b2f', '#ffffff'], RIMS = ['', '#c8d0e0', '#17181c', '#d8a63a', '#b0592e', '#ff2bd6', '#00c8ff', '#f4f4f4'], COST = 250;
  var X = C.paint = {}, all = null, store = null, panel = null, draft = null, on = false;
  function hex(v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : ''; }
  X.clean = function (o) { if (!o || typeof o !== 'object') return null; var r = { b: hex(o.b), f: Math.max(0, Math.min(FIN.length - 1, o.f | 0)), g: hex(o.g), r: hex(o.r) }; return r.b || r.g || r.r ? r : null; };
  function book() { if (all) return all; try { store = window.OASIS && OASIS.account && OASIS.account.store ? OASIS.account.store('city-paint') : null; all = store && store.get('v1') || {}; } catch (e) { all = {}; } if (typeof all !== 'object' || Array.isArray(all)) all = {}; return all; }
  function keep() { try { if (store) store.set('v1', all); } catch (e) { (C.log = C.log || []).push('paint: ' + e.message); } }
  X.of = function (i) { var c = CARS[i]; return c ? X.clean(book()[c[0]]) : null; };

  /* ---------- on the car ---------- */
  var rims = {}, white = new THREE.Color();
  function lookOf(m) { return m.userData.ocPaint || null; }
  function coat(mat, k) { // the paint itself, on whichever material the body has right now
    if (!mat || !mat.color) return; var f = FIN[k.f]; if (mat.ocPaint === k.id) return; mat.ocPaint = k.id; if (k.b) mat.color.set(k.b); if (!k.b) return; mat.roughness = f[1]; mat.metalness = f[2]; if (mat.clearcoat !== undefined) { mat.clearcoat = f[3]; mat.clearcoatRoughness = f[4]; }
  }
  function metal(m) { return m && m.isMeshStandardMaterial && !m.map && m.metalness > 0.6 && m.color; }
  function rim(o, k) { var m = o.material; if (o.userData.ocRim === undefined) { if (!metal(m) || Array.isArray(m)) return; o.userData.ocRim = m; } var src = o.userData.ocRim; if (!k.r) { o.material = src; return; } var id = src.uuid + k.r; if (!rims[id]) { rims[id] = src.clone(); rims[id].color.set(k.r); if (k.r !== '#c8d0e0') rims[id].roughness = Math.max(0.24, src.roughness); } if (o.material !== rims[id]) o.material = rims[id]; }
  X.on = function (m, look) { m.userData.ocPaint = look ? Object.assign({ id: [look.b, look.f, look.g, look.r].join() }, look) : null; m.userData.ocPainted = 0; put(m); };
  function put(m) {
    var k = lookOf(m); if (!k || m.userData.wk) return; var me = HERO.meta.get(m), hid = me && me.hid;
    if (m.userData.ocPainted === k.id && m.userData.ocHero === (me && me.hero || null)) return; m.userData.ocPainted = k.id; m.userData.ocHero = me && me.hero || null;
    m.traverse(function (o) {
      if (!o.isMesh || o.name === 'city') return; var u = o.userData;
      if (u.isBody && k.b) { var slot = hid && hid.find(function (h) { return h[0] === o && h[2]; }), mt = slot ? slot[2] : o.material; if (!u.ocOwn && mt && mt.color) { mt = mt.clone(); u.ocOwn = 1; if (slot) slot[2] = mt; else o.material = mt; } coat(mt, k); }
      if (k.g && o.material && o.material.map === UGT) { if (!u.ocOwn) { o.material = o.material.clone(); u.ocOwn = 1; } o.material.color.set(k.g); }
      for (var p = o; p && p !== m; p = p.parent) if (p.userData.wh || p.userData.r) { rim(o, k); break; }
    });
    if (me && k.b) { coat(me.pm, k); if (me.kc && me.kc.color) me.kc.color.set(k.b); }
  }
  var pick0 = pick; pick = function (i) { var r = pick0.apply(this, arguments); try { var k = OWN.has(i) ? X.of(i) : null; if (k) X.on(pm, k); } catch (e) {} return r; };
  /* the detailed model comes and goes with distance, so the cars that have a look of their own are checked now and then */
  var t = 0; C.ticks.push(function (dt) {
    t += dt || 0; if (t < 0.2) return; t = 0; if (typeof pm === 'undefined' || !pm) return;
    if (!on && OWN.has(ci)) { var k = X.of(ci), id = k ? [k.b, k.f, k.g, k.r].join() : ''; if ((pm.userData.ocPaint ? pm.userData.ocPaint.id : '') !== id && k) X.on(pm, k); }
    put(pm); for (var i = 0; i < ABN.length; i++) { var a = ABN[i]; if (a.i == null || !a.m) continue; if (a.m.userData.ocPaint === undefined) { var q = OWN.has(a.i) ? X.of(a.i) : null; if (q) X.on(a.m, q); else a.m.userData.ocPaint = null; } else put(a.m); }
    if (on && (panel.ci !== ci || onFoot && !panel.home)) shut();
  });

  /* ---------- the panel ---------- */
  function el(t, c, s) { var e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; }
  var css = el('style'); css.textContent = '#oc-paint{position:fixed;right:14px;top:112px;width:296px;max-height:calc(100vh - 140px);overflow:auto;z-index:31;background:rgba(12,10,20,.95);border:1px solid #ffffff26;border-radius:16px;padding:16px;color:#f1eef8;font:13px/1.45 system-ui,sans-serif;box-shadow:0 18px 50px #0009;display:none}#oc-paint.on{display:block}#oc-paint h3{margin:0;font-size:17px;font-weight:650}#oc-paint p{margin:2px 0 10px;color:#b7b0c8;font-size:12px}#oc-paint h4{margin:12px 0 6px;font-size:12px;font-weight:600;color:#d5cfe4}#oc-paint .sw{display:grid;grid-template-columns:repeat(8,1fr);gap:6px}#oc-paint .sw button{aspect-ratio:1;border-radius:8px;border:2px solid #ffffff22;padding:0;cursor:pointer;font:10px system-ui;color:#ddd}#oc-paint .sw button.on{border-color:#fff;box-shadow:0 0 0 2px #0008 inset}#oc-paint .seg{display:flex;flex-wrap:wrap;gap:6px}#oc-paint .seg button,#oc-paint .act button{border:1px solid #ffffff2e;background:#ffffff10;color:#f1eef8;border-radius:9px;padding:7px 10px;cursor:pointer;font:600 12px system-ui}#oc-paint .seg button.on{background:#fff;color:#14101f}#oc-paint .act{display:flex;gap:8px;margin-top:16px}#oc-paint .act .go{flex:1;background:#ff2bd6;border-color:#ff2bd6;color:#170312}#oc-paint .act .go:disabled{opacity:.45;cursor:default}#oc-paint button:focus-visible{outline:2px solid #fff;outline-offset:2px}#oc-paint input[type=color]{width:100%;height:30px;border:1px solid #ffffff2e;border-radius:9px;background:none;padding:2px;margin-top:6px}'; document.head.appendChild(css);
  var ui = el('div'); ui.id = 'oc-paint'; ui.setAttribute('role', 'dialog'); ui.setAttribute('aria-label', 'Paint shop'); document.body.appendChild(ui);
  ['keydown', 'keyup'].forEach(function (n) { ui.addEventListener(n, function (e) { if (e.key === 'Escape') { shut(); e.stopPropagation(); } }); });
  function row(title, list, key, none) { ui.appendChild(el('h4', '', title)); var g = el('div', 'sw'); list.forEach(function (c) { var b = el('button', draft[key] === c ? 'on' : '', c ? '' : none); b.setAttribute('aria-label', c || none); b.style.background = c || '#ffffff0d'; b.onclick = function () { draft[key] = c; show(); }; g.appendChild(b); }); ui.appendChild(g); }
  function show() { X.on(pm, Object.assign({}, draft)); render(); }
  function render() {
    ui.textContent = ''; ui.appendChild(el('h3', '', 'Paint shop')); ui.appendChild(el('p', '', CARS[ci][0]));
    row('Body', BODY, 'b', ''); var own = el('input'); own.type = 'color'; own.value = draft.b || '#d9142b'; own.setAttribute('aria-label', 'Any body colour'); own.oninput = function () { draft.b = hex(own.value); X.on(pm, Object.assign({}, draft)); }; own.onchange = show; ui.appendChild(own);
    ui.appendChild(el('h4', '', 'Finish')); var s = el('div', 'seg'); FIN.forEach(function (f, i) { var b = el('button', draft.f === i ? 'on' : '', f[0]); b.onclick = function () { draft.f = i; if (!draft.b) draft.b = '#' + (body() || white).getHexString(); show(); }; s.appendChild(b); }); ui.appendChild(s);
    row('Underglow', GLOW, 'g', 'As is'); row('Rims', RIMS, 'r', 'As is');
    var a = el('div', 'act'), same = JSON.stringify(draft) === panel.was, go = el('button', 'go', cash < COST ? 'You need $' + COST : 'Paint it for $' + COST), no = el('button', '', 'Close'); go.disabled = same || cash < COST; go.onclick = buy; no.onclick = shut; a.appendChild(go); a.appendChild(no); ui.appendChild(a);
  }
  function body() { var c = null; pm.traverse(function (o) { if (!c && o.userData.isBody) { var me = HERO.meta.get(pm); c = me && me.pm ? me.pm.color : o.material && o.material.color; } }); return c; }
  function buy() { if (cash < COST) return; var k = X.clean(draft); if (!k) return; cash -= COST; book()[CARS[ci][0]] = k; keep(); save(); sfx('door'); panel.was = JSON.stringify(draft); msg(CARS[ci][0] + ' is painted', '#ff2bd6'); if (typeof X.changed === 'function') X.changed(); render(); }
  function shut() { if (!on) return; on = false; ui.classList.remove('on'); if (panel.ci === ci && JSON.stringify(draft) !== panel.was) { pick(ci); if (onFoot) pm.visible = true; } }                 // not bought: a fresh car with the look it had
  X.open = function () {
    if (!run || on) return; if (onFoot || pl.dead) { msg('Sit in the car you want to paint', '#ffc14d'); return; } if (!OWN.has(ci)) { msg('You can only paint a car you own', '#ffc14d'); return; }
    book(); draft = Object.assign({ b: '', f: 0, g: '', r: '' }, X.of(ci)); panel = { ci: ci, was: JSON.stringify(draft) }; on = true; ui.classList.add('on'); render();
  };
  try { var set = $('set'); if (set) { var b = el('button', '', 'PAINT SHOP…'); b.onclick = function () { set.style.display = 'none'; X.open(); }; set.appendChild(b); } } catch (e) {}
})();
