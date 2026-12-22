/* =====================================================================================
   DIGITAL WILDS · cine.js: cinematics + photo mode.

   1. FIRST SIGHTING: the first time the hunter sees (or is spotted by) a large monster of a
      species, a 4-6 s shot plays: letterbox bars, the HUD fades away, the camera swings down
      to a low angle on the monster's head, a title card (name, epithet from the bestiary
      blurb, rank/element) and a slight slow motion, then a smooth hand-back to the game
      camera. Once per species (localStorage 'oasis.dw.cine.v1'). Any key or click skips it.
      Never while the hunter is hurt, was just hit, or a monster is attacking.
   2. FINAL BLOW: when the hunter kills a large monster, a short slow-motion punch-in.
   3. PHOTO MODE (V): freezes (or slows) the world, frees an orbit/dolly camera limited to
      25 m around the hunter, hides the HUD, and offers exposure / vignette / grain / FOV /
      roll and four filters (Neutral, Golden, Cool, B&W Film). Enter/Space saves a PNG and
      shows a download link. Esc or V leaves and restores everything exactly.

   Integration is non-destructive: this file never chains main.js callbacks. It POLLS the
   ecosystem each frame (spotted / alive transitions), wraps stage.render (like fx.js) to
   override the camera + grade uniforms only while a shot or photo mode is active (set,
   render, restore), and wraps hunter/bird/mon/eco .update once to scale dt (CINE.ts,
   1 = untouched) for slow motion.
   Debug: DWDBG.cine.intro(monster|'vharkhal'|undefined), .finale(m), .photo(on), .stats(),
   .reset() (forget seen species), .capture(), .filter(name).
   ===================================================================================== */
(function () {
  'use strict';
  var DW = window.DW = window.DW || {};
  if (DW.cine && DW.cine.__real) return;
  if (!window.THREE) return;

  var LSK = 'oasis.dw.cine.v1', PHOTO_KEY = 'KeyV', LIMIT = 25;
  var V3 = THREE.Vector3, Q4 = THREE.Quaternion;
  var stats = { intros: 0, finales: 0, photos: 0, captures: 0, skips: 0, cpuMs: 0, errors: 0, last: null, err: null };
  var C = { ts: 1, shot: null };
  function note(e) { stats.errors++; stats.err = String(e && e.message || e); if (stats.errors <= 3 && window.console) console.warn('[dw cine]', e); }
  function now() { return performance.now() / 1000; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function damp(a, b, k, dt) { return a + (b - a) * (1 - Math.exp(-k * dt)); }
  function ground(x, z) { var g = 0; try { g = DW.height ? DW.height(x, z) : 0; } catch (e) {} return Math.max(g, (DW.WATER != null ? DW.WATER : -1e9) + 0.25); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ------------------------------------------------------------ save */
  var store = (function () { try { var s = JSON.parse(localStorage.getItem(LSK) || '{}'); return s && typeof s === 'object' ? s : {}; } catch (e) { return {}; } })();
  if (!store.seen || typeof store.seen !== 'object') store.seen = {};
  function persist() { try { localStorage.setItem(LSK, JSON.stringify(store)); } catch (e) {} }

  /* ------------------------------------------------------------ DOM: letterbox, title card, photo panel */
  var css = [
    '#dwc-bars{position:fixed;left:0;top:0;right:0;bottom:0;pointer-events:none;z-index:9990}',
    '#dwc-bars i{position:absolute;left:0;right:0;height:11.5vh;background:#060504;transition:transform .8s cubic-bezier(.2,.7,.2,1)}',
    '#dwc-bars i.t{top:0;transform:translateY(-101%)}#dwc-bars i.b{bottom:0;transform:translateY(101%)}',
    '#dwc-bars.on i{transform:none}#dwc-bars.thin i{height:6.5vh}',
    // soft scrim behind the title card so the name and epithet read over bright sky or pale hide
    '#dwc-bars::after{content:"";position:absolute;left:0;bottom:11.5vh;width:72vw;height:50vh;background:radial-gradient(ellipse 60% 55% at 22% 78%,rgba(8,6,4,.5),rgba(8,6,4,0) 100%);opacity:0;transition:opacity 1.2s ease}',
    '#dwc-bars.on:not(.thin)::after{opacity:1}',
    '#dwc-card{position:fixed;left:7.5vw;bottom:17vh;z-index:9991;pointer-events:none;color:#efe4c8;font-family:"Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif;opacity:0;transform:translateY(10px);transition:opacity .9s ease,transform 1.1s cubic-bezier(.2,.7,.2,1);text-shadow:0 2px 14px rgba(0,0,0,.75),0 0 2px rgba(0,0,0,.6);max-width:62vw}',
    '#dwc-card.on{opacity:1;transform:none}',
    '#dwc-card .k{font:600 12px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.42em;text-transform:uppercase;color:#d8b878;opacity:.92}',
    '#dwc-card .n{font-size:clamp(34px,4.4vw,58px);line-height:1.02;letter-spacing:.16em;text-transform:uppercase;margin:12px 0 0;transition:letter-spacing 4.5s cubic-bezier(.1,.6,.2,1)}',
    '#dwc-card.on .n{letter-spacing:.24em}',
    '#dwc-card .r{height:1px;width:0;margin:14px 0 12px;background:linear-gradient(90deg,#e0c07a,rgba(224,192,122,0));transition:width 1.6s .35s cubic-bezier(.2,.7,.2,1)}',
    '#dwc-card.on .r{width:min(520px,52vw)}',
    '#dwc-card .e{font-size:21px;font-style:italic;letter-spacing:.02em;color:#f3ead6;opacity:0;transition:opacity 1.2s .7s ease}',
    '#dwc-card.on .e{opacity:.95}',
    '#dwc-card .d{font:600 11px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.3em;text-transform:uppercase;color:#e2d6b8;margin-top:14px;opacity:0;transition:opacity 1s 1.1s ease}',
    '#dwc-card.on .d{opacity:1}',
    '#dwc-fin{position:fixed;left:0;right:0;bottom:12vh;z-index:9991;pointer-events:none;text-align:center;color:#efe4c8;font-family:"Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif;opacity:0;transition:opacity .5s ease;text-shadow:0 2px 14px rgba(0,0,0,.8)}',
    '#dwc-fin.on{opacity:1}',
    '#dwc-fin .n{font-size:34px;letter-spacing:.3em;text-transform:uppercase;transition:letter-spacing 2.4s cubic-bezier(.1,.6,.2,1)}#dwc-fin.on .n{letter-spacing:.4em}',
    '#dwc-fin .r{height:1px;width:0;margin:10px auto 9px;background:linear-gradient(90deg,rgba(224,192,122,0),#e0c07a,rgba(224,192,122,0));transition:width 1.2s .15s ease}#dwc-fin.on .r{width:min(380px,40vw)}',
    '#dwc-fin .k{font:600 12px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.5em;text-transform:uppercase;color:#d8b878}',
    '#dwc-skip{position:fixed;right:3.2vw;bottom:3.4vh;z-index:9992;pointer-events:none;font:500 11px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.24em;text-transform:uppercase;color:#cfc4aa;opacity:0;transition:opacity .6s}',
    '#dwc-skip.on{opacity:.6}',
    'body.dwc-nohud>*:not(canvas):not(.dwc-keep):not(script):not(style):not(link){opacity:0!important;pointer-events:none!important;transition:opacity .35s}',
    '#dwc-flash{position:fixed;left:0;top:0;right:0;bottom:0;background:#fff;opacity:0;pointer-events:none;z-index:9993;transition:opacity .45s}',
    '#dwc-photo{position:fixed;right:18px;top:18px;width:252px;z-index:9994;display:none;background:rgba(14,12,10,.72);backdrop-filter:blur(6px);border:1px solid rgba(232,212,160,.22);border-radius:10px;padding:12px 14px;color:#eadfc4;font:12px/1.35 "Segoe UI",system-ui,sans-serif;user-select:none}',
    '#dwc-photo.on{display:block}#dwc-photo.min .bd{display:none}',
    '#dwc-photo h3{margin:0 0 8px;font:600 11px/1 "Segoe UI",system-ui,sans-serif;letter-spacing:.34em;color:#e0c07a}',
    '#dwc-photo .row{display:flex;align-items:center;gap:6px;margin:6px 0}#dwc-photo .row label{width:72px;color:#bfb49a}',
    '#dwc-photo input[type=range]{flex:1;accent-color:#d8b46a;height:14px}',
    '#dwc-photo .v{width:34px;text-align:right;color:#cfc4aa;font-variant-numeric:tabular-nums}',
    '#dwc-photo .seg{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}',
    '#dwc-photo button,#dwc-photo a.btn{flex:1;min-width:52px;background:rgba(255,255,255,.07);color:#eadfc4;border:1px solid rgba(232,212,160,.2);border-radius:6px;padding:5px 6px;font:12px "Segoe UI",system-ui,sans-serif;cursor:pointer;text-align:center;text-decoration:none}',
    '#dwc-photo button.sel{background:rgba(216,180,106,.3);border-color:#d8b46a;color:#fff6e0}',
    '#dwc-photo button.go{background:#c99a4a;color:#1a140c;border-color:#e0c07a;font-weight:600}',
    '#dwc-photo .hint{color:#9d937c;font-size:11px;margin-top:8px}',
    '#dwc-photo .out{margin-top:8px;display:none}#dwc-photo .out.on{display:block}',
    '#dwc-photo .out img{width:100%;border-radius:4px;display:block;margin-bottom:6px;border:1px solid rgba(232,212,160,.25)}',
    '#dwc-grain{position:fixed;left:0;top:0;right:0;bottom:0;pointer-events:none;z-index:9989;display:none}'
  ].join('\n');
  var dom = null;
  function el(tag, id, cls, html) { var e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
  function buildDom() {
    if (dom) return dom;
    if (!document.body) return null;
    var st = el('style'); st.textContent = css; document.head.appendChild(st);
    dom = {};
    dom.bars = el('div', 'dwc-bars', 'dwc-keep', '<i class="t"></i><i class="b"></i>');
    dom.card = el('div', 'dwc-card', 'dwc-keep', '<div class="k"></div><div class="n"></div><div class="r"></div><div class="e"></div><div class="d"></div>');
    dom.skip = el('div', 'dwc-skip', 'dwc-keep', 'any key · skip');
    dom.flash = el('div', 'dwc-flash', 'dwc-keep');
    dom.fin = el('div', 'dwc-fin', 'dwc-keep', '<div class="n"></div><div class="r"></div><div class="k">felled</div>');
    [dom.bars, dom.card, dom.skip, dom.flash, dom.fin].forEach(function (e) { document.body.appendChild(e); });
    return dom;
  }

  /* ------------------------------------------------------------ temps */
  var tA = new V3(), tB = new V3(), tC = new V3(), tD = new V3(), baseP = new V3(), baseQ = new Q4(), shQ = new Q4(), rollQ = new Q4();
  var lookM = new THREE.Matrix4(), UP = new V3(0, 1, 0), ZAX = new V3(0, 0, 1);
  function lookQuat(from, to, out) { lookM.lookAt(from, to, UP); return out.setFromRotationMatrix(lookM); }

  /* ------------------------------------------------------------ monster helpers */
  function D() { return window.DWDBG; }
  function spOf(m, isV) { return isV ? (DW.SP && DW.SP.vharkhal) || { id: 'vharkhal', name: 'Vharkhal' } : m && m.sp; }
  function radOf(m, isV) { return isV ? 5.5 : Math.max(1.2, (m && m.radius) || 2); }
  function headPt(m, isV, out) {
    var d = D();
    if (isV && m.lockPt && m.lockPt.lengthSq() > 0) return out.copy(m.lockPt);
    try {
      var cs = d && d.eco && d.eco.cols ? d.eco.cols(m) : null;
      if (cs) for (var i = 0; i < cs.length; i++) if (cs[i].part === 'head' && cs[i].wp) return out.copy(cs[i].wp);
    } catch (e) {}
    return out.set(m.pos.x, m.pos.y + radOf(m, isV) * 1.1, m.pos.z);
  }
  function biomeName(sp) { try { var b = DW.BIOMES[sp.biomes[0]]; return b ? b.name : ''; } catch (e) { return ''; } }
  var EL_WORD = { fire: 'Ember-Hearted', water: 'Tide-Born', ice: 'Frost-Breathed', shock: 'Storm-Crowned', thunder: 'Storm-Crowned', poison: 'Venom-Veined', dragon: 'Elder-Blooded', earth: 'Stone-Hided', wind: 'Gale-Winged', light: 'Dawn-Kissed', dark: 'Dusk-Clad' };
  var TEMPER_WORD = { aggressive: 'Wrathful', territorial: 'Watchful', skittish: 'Wary', docile: 'Patient' };
  function epithet(sp) {
    var b = sp && sp.blurb ? String(sp.blurb) : '';
    // regional variants carry a generated "A <biome> line of the <family>." prefix: the real line follows it
    b = b.replace(/^An?\s+[^.]*?\bline of the\b[^.]*\.\s*/, '');
    var parts = b.split(/\.\s|\.$|!\s|\?\s/), s = '';
    for (var i = 0; i < parts.length && !s; i++) {
      var t = parts[i].trim();
      if (/^(A|An|The)\s/.test(t) || /^[A-Z][a-z]+'s\s/.test(t) || /^The\s/.test(t)) s = t;
    }
    if (s) {
      s = s.replace(/^(A|An)\s+/, 'The ');
      if (s.length > 64) { var cut = s.lastIndexOf(',', 64); if (cut < 26) cut = s.search(/\s(that|which|who|with)\s/); if (cut < 26 || cut > 64) cut = s.lastIndexOf(' ', 60); s = s.slice(0, cut); }
      return s.replace(/[,;:\s]+$/, '');
    }
    var w = (sp && EL_WORD[sp.element]) || TEMPER_WORD[sp && sp.temper] || 'Old';
    var bn = biomeName(sp);
    return 'The ' + w + ' ' + (sp && sp.apex ? 'Sovereign' : 'Lord') + ' of ' + (bn ? 'the ' + bn.replace(/^The\s+/, '') : 'the Wilds');
  }
  function detail(sp) {
    var p = ['rank ' + (sp.rank || 2)];
    try { if (sp.element && sp.element !== 'none' && DW.ELEMENTS && DW.ELEMENTS[sp.element]) p.push(DW.ELEMENTS[sp.element].name); } catch (e) {}
    if (sp.apex) p.unshift('apex');
    return p.join('  ·  ');
  }

  /* ------------------------------------------------------------ slow motion: scale dt of the sim objects (wrapped once, never re-wrapped) */
  function wrapUpd(o) {
    if (!o || typeof o.update !== 'function' || o.__dwcineUpd) return;
    var f = o.update;
    o.update = function (dt) {
      if (C.ts !== 1 && typeof dt === 'number') { var a = Array.prototype.slice.call(arguments); a[0] = dt * C.ts; return f.apply(this, a); }
      return f.apply(this, arguments);
    };
    try { Object.defineProperty(o, '__dwcineUpd', { value: true, enumerable: false, configurable: true }); } catch (e) { o.__dwcineUpd = true; }
  }

  /* ------------------------------------------------------------ input gating during shots */
  var gate = { set: false, prev: false };
  function suspendInput(on) {
    var d = D(), inp = d && d.ctx && d.ctx.input; if (!inp) return;
    if (on && !gate.set) { gate.prev = !!inp.suspended; inp.suspended = true; gate.set = true; }
    else if (!on && gate.set) { gate.set = false; if (!(d.ctx.uiMode)) inp.suspended = gate.prev; }
  }
  var hudHidden = { intro: false, photo: false, finale: false };
  function hideHud(who, on) { hudHidden[who] = on; if (document.body) document.body.classList.toggle('dwc-nohud', hudHidden.intro || hudHidden.photo || hudHidden.finale); }

  /* ------------------------------------------------------------ shots */
  function startShot(kind, m, isV, force) {
    var d = D(); if (!d || !d.ctx || !m || !m.pos) return null;
    if (P.on) return null;
    if (C.shot) endShot();
    var sp = spOf(m, isV) || { id: '?', name: 'Unknown' };
    var cam = d.ctx.camera, s = {
      kind: kind, m: m, isV: !!isV, sp: sp, t: 0, lin: 0, w: 0, ending: false,
      dur: kind === 'intro' ? 5.6 : 3.0, inT: kind === 'intro' ? 0.95 : 0.22, outT: kind === 'intro' ? 1.0 : 0.85,
      slow: kind === 'intro' ? 0.4 : 0.16, side: Math.random() < 0.5 ? -1 : 1, ok: false, pos: new V3(), tgt: new V3(), fov: cam.fov, hp0: d.hunter ? d.hunter.hp : 0
    };
    C.shot = s; buildDom();
    if (kind === 'intro') {
      store.seen[sp.id] = Date.now(); persist(); stats.intros++;
      suspendInput(true); hideHud('intro', true);
      if (dom) {
        dom.bars.className = 'dwc-keep on';
        var q = dom.card.children;
        q[0].textContent = 'first sighting' + (biomeName(sp) ? '  ·  ' + biomeName(sp) : '');
        q[1].textContent = sp.name; q[3].textContent = epithet(sp); q[4].textContent = detail(sp);
        dom.card.classList.remove('on'); dom.skip.classList.add('on');
      }
      try { var K = window.OASIS && OASIS.Kit; if (K && K.audio && K.audio.tone) K.audio.tone(82, 2.6, { type: 'sine', vol: 0.05, slide: 62 }); } catch (e) {}
    } else {
      stats.finales++;
      hideHud('finale', true);
      if (dom) {
        dom.bars.className = 'dwc-keep on thin';
        dom.fin.children[0].textContent = sp.name; dom.fin.classList.remove('on');
      }
    }
    stats.last = kind + ':' + sp.name;
    return s;
  }
  function endShot() {
    var s = C.shot; if (!s) return;
    C.shot = null; C.ts = 1;
    if (s.kind === 'intro') { suspendInput(false); hideHud('intro', false); }
    else hideHud('finale', false);
    if (dom) { dom.bars.className = 'dwc-keep'; dom.card.classList.remove('on'); dom.skip.classList.remove('on'); dom.fin.classList.remove('on'); }
  }
  function skipShot() { var s = C.shot; if (!s || s.ending) return; s.ending = true; stats.skips++; if (dom) { dom.card.classList.remove('on'); dom.skip.classList.remove('on'); } }

  // returns true when the camera/fov was overridden this frame
  function shotFrame(s, dt, cam, d) {
    s.t += dt;
    var h = d.hunter, m = s.m;
    var lost = !m || !m.pos || (s.kind === 'intro' && (!m.alive || (h && (h.state === 'dead' || h.hp < s.hp0 - 0.5)))) || d.ctx.uiMode || (d.ctx.paused && s.kind === 'intro');
    if (lost || s.t > s.dur - s.outT) { if (!s.ending) { s.ending = true; if (dom) { dom.card.classList.remove('on'); dom.skip.classList.remove('on'); } } }
    s.lin = s.ending ? s.lin - dt / s.outT : Math.min(1, s.lin + dt / s.inT);
    if (s.ending && s.lin <= 0) { endShot(); return false; }
    var w = s.w = ease(s.lin);
    if (s.kind === 'intro' && !s.ending && s.t > s.inT * 0.7 && dom && !dom.card.classList.contains('on')) dom.card.classList.add('on');
    baseP.copy(cam.position); baseQ.copy(cam.quaternion);
    var R = radOf(m, s.isV), head = headPt(m, s.isV, tA);
    if (s.kind === 'intro') {
      C.ts = 1 - (1 - s.slow) * w;
      var fx = head.x - m.pos.x, fz = head.z - m.pos.z, fl = Math.hypot(fx, fz);
      if (fl < 0.25) { fx = Math.sin(m.yaw || 0); fz = Math.cos(m.yaw || 0); fl = 1; }
      fx /= fl; fz /= fl;
      var u = clamp(s.t / s.dur, 0, 1), ang = s.side * (0.62 - 0.3 * u), dist = R * 1.9 + 3.2 - u * R * 0.45;
      var ca = Math.cos(ang), sa = Math.sin(ang), dx = fx * ca - fz * sa, dz = fx * sa + fz * ca;
      var px = head.x + dx * dist, pz = head.z + dz * dist, py = ground(px, pz) + 0.55 + R * 0.12;
      tB.set(px, Math.max(py, head.y - R * 1.2), pz);
      tC.set(head.x, head.y + R * 0.08, head.z);
      if (!s.ok) { s.pos.copy(tB); s.tgt.copy(tC); s.ok = true; }
      s.pos.x = damp(s.pos.x, tB.x, 3, dt); s.pos.y = damp(s.pos.y, tB.y, 3, dt); s.pos.z = damp(s.pos.z, tB.z, 3, dt);
      s.tgt.x = damp(s.tgt.x, tC.x, 5, dt); s.tgt.y = damp(s.tgt.y, tC.y, 5, dt); s.tgt.z = damp(s.tgt.z, tC.z, 5, dt);
      s.pos.y = Math.max(s.pos.y, ground(s.pos.x, s.pos.z) + 0.35);
      lookQuat(s.pos, s.tgt, shQ);
      cam.position.lerpVectors(baseP, s.pos, w);
      cam.quaternion.copy(baseQ).slerp(shQ, w);
      s.fovNow = cam.fov + (Math.min(cam.fov, 46) - cam.fov) * w;
    } else {
      // final blow: slow motion that eases back to full speed, a punch toward the head, tighter lens
      if (dom && dom.fin) { var fo = !s.ending && s.t > 0.3; if (fo !== dom.fin.classList.contains('on')) dom.fin.classList.toggle('on', fo); }
      var sl = s.t < 0.9 ? s.slow : s.slow + (1 - s.slow) * ease((s.t - 0.9) / (s.dur - 0.9));
      C.ts = 1 - (1 - sl) * w;
      var gap = baseP.distanceTo(head), k = clamp((gap - R * 1.6) / Math.max(gap, 0.01), 0, 0.32);
      tB.copy(baseP).lerp(head, k * w);
      tB.y = Math.max(tB.y, ground(tB.x, tB.z) + 0.4);
      cam.position.copy(tB);
      lookQuat(tB, head, shQ); cam.quaternion.copy(baseQ).slerp(shQ, 0.55 * w);
      s.fovNow = cam.fov - 13 * w;
    }
    return true;
  }

  /* ------------------------------------------------------------ watching the wilds (polling, no callback chaining) */
  var seenState = typeof WeakMap === 'function' ? new WeakMap() : null, pollT = 0, lastHp = -1, hurtT = -99;
  function calm(d, target) {
    var h = d.hunter; if (!h || h.state === 'dead') return false;
    if (h.maxHp && h.hp < h.maxHp * 0.6) return false;
    if (now() - hurtT < 6) return false;
    if (target.wasHit > 0 || target.state === 'attack') return false;
    var ms = d.eco && d.eco.monsters || [];
    for (var i = 0; i < ms.length; i++) { var o = ms[i]; if (o === target || !o.alive || o.dormant || o.tamed) continue; if ((o.state === 'attack' || o.wasHit > 0) && o.pos.distanceTo(h.pos) < 50) return false; }
    var X = d.mon; if (X && X !== target && X.alive && X.wasHit > 0 && X.pos.distanceTo(h.pos) < 60) return false;
    return true;
  }
  function inView(cam, p) {
    tD.set(0, 0, -1).applyQuaternion(cam.quaternion);
    var dx = p.x - cam.position.x, dy = p.y - cam.position.y, dz = p.z - cam.position.z, l = Math.hypot(dx, dy, dz) || 1;
    return (dx * tD.x + dy * tD.y + dz * tD.z) / l > 0.6;
  }
  function watch(d, dt, cam) {
    var h = d.hunter; if (!h || !h.pos) return;
    if (lastHp >= 0 && h.hp < lastHp - 0.01) hurtT = now();
    lastHp = h.hp;
    var ms = d.eco && d.eco.monsters ? d.eco.monsters : [], list = ms.slice ? ms.slice() : [];
    if (d.mon && d.mon.pos) list.push(d.mon);
    // deaths: a large monster the hunter just killed -> final-blow shot
    for (var i = 0; i < list.length; i++) {
      var m = list[i], isV = m === d.mon, st = seenState ? seenState.get(m) : m.__dwcine;
      if (!st) { st = { alive: !!m.alive, spotted: !!m.spotted }; if (seenState) seenState.set(m, st); else m.__dwcine = st; continue; }
      if (st.alive && !m.alive && !C.shot && !P.on) {
        var byPlayer = isV ? m.wasHit > 0 : m.lastHitBy === 'player' && m.wasHit > 0;
        if (byPlayer && m.pos.distanceTo(h.pos) < 90 && !d.ctx.paused && !d.ctx.uiMode) startShot('finale', m, isV);
      }
      st.spottedNow = !st.spotted && !!m.spotted;
      st.alive = !!m.alive; st.spotted = !!m.spotted;
    }
    // first sightings
    pollT -= dt; if (pollT > 0 || C.shot || P.on || API.muted || d.ctx.paused || d.ctx.uiMode || document.hidden) return;
    pollT = 0.3;
    var best = null, bd = 1e9;
    for (var j = 0; j < list.length; j++) {
      var a = list[j], v = a === d.mon, sp = spOf(a, v);
      if (!sp || !a.alive || a.dormant || a.tamed || store.seen[sp.id]) continue;
      var s2 = seenState ? seenState.get(a) : a.__dwcine;
      var dd = a.pos.distanceTo(h.pos), reach = v ? 95 : 48 + radOf(a, v) * 6;
      if (dd > reach) continue;
      if (!(s2 && s2.spottedNow) && !inView(cam, headPt(a, v, tA))) continue;
      if (!calm(d, a)) continue;
      if (dd < bd) { bd = dd; best = a; }
    }
    if (best) startShot('intro', best, best === d.mon);
  }

  /* ------------------------------------------------------------ photo mode */
  var FILTERS = {
    neutral: { label: 'Neutral', sat: 1, con: 0, tint: [1, 1, 1], lift: [0, 0, 0] },
    golden: { label: 'Golden', sat: 1.1, con: 0.05, tint: [1.1, 0.99, 0.8], lift: [0.018, 0.008, -0.006] },
    cool: { label: 'Cool', sat: 0.9, con: 0.03, tint: [0.86, 0.97, 1.13], lift: [-0.006, 0.004, 0.02] },
    bw: { label: 'B&W Film', sat: 0, con: 0.2, tint: [1.03, 1, 0.95], lift: [0.012, 0.012, 0.012], grain: 0.11 }
  };
  var P = { on: false, slow: false, filter: 'neutral', ev: 0, vig: 0.3, grain: 0.035, fov: 60, roll: 0, yaw: 0, pitch: 0.2, dist: 5, pivot: new V3(), keys: {}, drag: null, prev: null, want: false, url: null, panel: null };
  function grade(d) { try { return d.ctx.stage.grade.uniforms; } catch (e) { return null; } }
  function buildPanel() {
    if (P.panel) return P.panel;
    if (!buildDom()) return null;
    var p = el('div', 'dwc-photo', 'dwc-keep');
    var segF = Object.keys(FILTERS).map(function (k, i) { return '<button data-f="' + k + '" title="' + (i + 1) + '">' + FILTERS[k].label + '</button>'; }).join('');
    function row(id, label, min, max, step) { return '<div class="row"><label>' + label + '</label><input type="range" data-s="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '"><span class="v" data-v="' + id + '"></span></div>'; }
    p.innerHTML = '<h3>PHOTO MODE</h3><div class="bd">' +
      '<div class="seg">' + segF + '</div>' +
      row('ev', 'Exposure', -1.5, 1.5, 0.05) + row('vig', 'Vignette', 0, 1, 0.01) + row('grain', 'Grain', 0, 0.25, 0.005) + row('fov', 'Lens (FOV)', 18, 100, 1) + row('roll', 'Roll', -30, 30, 0.5) +
      '<div class="seg"><button data-t="freeze">Frozen</button><button data-t="slow">Slow</button></div>' +
      '<div class="seg"><button class="go" data-a="shot">Capture (Enter)</button><button data-a="exit">Exit (Esc)</button></div>' +
      '<div class="out"><img alt=""><a class="btn" download="digital-wilds.png">Save PNG</a></div>' +
      '<div class="hint">Drag: orbit · Right-drag / WASD: move · Q/E: down/up · Wheel: dolly · 1-4: filters · H: hide panel</div></div>';
    document.body.appendChild(p);
    p.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null; if (!b) return;
      if (b.dataset.f) setFilter(b.dataset.f);
      else if (b.dataset.t) setSlow(b.dataset.t === 'slow');
      else if (b.dataset.a === 'shot') capture();
      else if (b.dataset.a === 'exit') photo(false);
      b.blur();
    });
    p.addEventListener('input', function (e) {
      var k = e.target.dataset && e.target.dataset.s; if (!k) return;
      P[k] = +e.target.value; syncPanel();
    });
    p.addEventListener('change', function (e) { if (e.target.blur) e.target.blur(); });
    P.panel = p; return p;
  }
  function syncPanel() {
    var p = P.panel; if (!p) return;
    Array.prototype.forEach.call(p.querySelectorAll('[data-f]'), function (b) { b.classList.toggle('sel', b.dataset.f === P.filter); });
    Array.prototype.forEach.call(p.querySelectorAll('[data-t]'), function (b) { b.classList.toggle('sel', (b.dataset.t === 'slow') === P.slow); });
    ['ev', 'vig', 'grain', 'fov', 'roll'].forEach(function (k) {
      var i = p.querySelector('[data-s="' + k + '"]'), v = p.querySelector('[data-v="' + k + '"]');
      if (i && document.activeElement !== i) i.value = P[k];
      if (v) v.textContent = k === 'ev' ? (P.ev >= 0 ? '+' : '') + P.ev.toFixed(1) : k === 'fov' ? Math.round(P.fov) + '°' : k === 'roll' ? Math.round(P.roll) + '°' : P[k].toFixed(2);
    });
  }
  function setFilter(f) { if (!FILTERS[f]) return P.filter; P.filter = f; if (FILTERS[f].grain != null && P.grain < FILTERS[f].grain) P.grain = FILTERS[f].grain; syncPanel(); return f; }
  function setSlow(on) {
    P.slow = !!on; var d = D();
    if (P.on && d && d.ctx) { d.ctx.paused = !P.slow; C.ts = P.slow ? 0.12 : 1; }
    syncPanel();
  }
  /* Root cause of the pause-menu flash on Esc: photo(false) ran inside the Escape keydown and setUI(false)
     re-requested pointer lock right there. Escape is the browser's own "leave pointer lock" gesture, so the
     freshly granted lock was revoked by the same key press, the kit saw an unlock and opened its pause menu.
     Leaving with Esc now restores the play state WITHOUT re-locking, and asks for the lock only after the
     Escape key is released (or the player clicks the world, which the kit handles itself). */
  var relock = { pending: false, t: 0 };
  function relockNow() {
    if (!relock.pending) return; relock.pending = false; clearTimeout(relock.t);
    try { var d = D(), c = d && d.ctx; if (c && c.input && !c.uiMode && !P.on && !(c.pause && c.pause.open) && typeof c.input.lock === 'function') c.input.lock(); } catch (e) { note(e); }
  }
  function photo(on, viaKey) {
    try {
      var d = D(); if (!d || !d.ctx || !d.ctx.camera || !d.hunter) return false;
      if (on === undefined) on = !P.on;
      on = !!on; if (on === P.on) return P.on;
      var c = d.ctx, cam = c.camera, h = d.hunter, g = grade(d);
      if (on) {
        if (c.pause && c.pause.open) return false;
        if (C.shot) endShot();
        if (!buildPanel()) return false;
        P.prev = { pos: cam.position.clone(), quat: cam.quaternion.clone(), fov: cam.fov, paused: c.paused, ui: c.uiMode, susp: c.input ? c.input.suspended : false };
        P.pivot.set(h.pos.x, h.pos.y + 1.4, h.pos.z);
        tA.copy(cam.position).sub(P.pivot);
        P.dist = clamp(tA.length(), 1.2, LIMIT); P.yaw = Math.atan2(tA.x, tA.z); P.pitch = Math.asin(clamp(tA.y / (tA.length() || 1), -0.99, 0.99));
        P.fov = Math.round(cam.fov); P.roll = 0; P.ev = 0; P.keys = {}; P.drag = null;
        if (g) { P.vig = +g.uVignette.value.toFixed(2); P.grain = +g.uGrain.value.toFixed(3); }
        P.on = true; stats.photos++;
        guardUnlock(true);
        if (c.setUI) c.setUI(true);
        c.paused = !P.slow; C.ts = P.slow ? 0.12 : 1;
        hideHud('photo', true);
        P.panel.classList.add('on'); P.panel.classList.remove('min'); syncPanel();
      } else {
        P.on = false; P.drag = null; P.keys = {};
        var pv = P.prev || {};
        C.ts = 1; c.paused = !!pv.paused;
        if (!pv.ui && c.setUI) {
          if (viaKey && c.input && c.hud && c.hud.root) {
            // same as setUI(false) minus the immediate pointer re-lock (see relock above)
            c.uiMode = false; c.input.suspended = false; c.hud.root.classList.remove('ui'); c.input.wantLock = true;
            relock.pending = true; clearTimeout(relock.t); relock.t = setTimeout(relockNow, 900);
          } else c.setUI(false);
        }
        if (c.input && pv.susp != null && !c.uiMode) c.input.suspended = pv.susp;
        if (pv.pos) { cam.position.copy(pv.pos); cam.quaternion.copy(pv.quat); cam.fov = pv.fov; cam.updateProjectionMatrix(); }
        hideHud('photo', false);
        if (P.panel) P.panel.classList.remove('on');
        guardUnlock(false);
      }
      return P.on;
    } catch (e) { note(e); return P.on; }
  }
  /* Leaving photo mode hands the mouse back (setUI(false) -> pointer re-lock). A lock that fails or
     bounces fires the kit's onUnlock, which would pop the pause menu right after the player left photo
     mode. Mute that one path while photo mode is open and for a short grace after, then restore the
     original handler; a pause menu that still appears in the grace window without the player pressing
     Esc/P is closed again. */
  var UG = { on: false, fn: null, wrap: null, until: 0, watchUntil: 0, userPause: 0 };
  function guardUnlock(on) {
    var d = D(), inp = d && d.ctx && d.ctx.input; if (!inp) return;
    if (on) {
      if (!UG.on) {
        UG.fn = inp.onUnlock; UG.on = true;
        UG.wrap = inp.onUnlock = function () { if (P.on || now() < UG.until) return; if (typeof UG.fn === 'function') return UG.fn.apply(this, arguments); };
      }
      UG.until = Infinity; UG.watchUntil = 0;
    } else {
      UG.until = now() + 1.5; UG.watchUntil = now() + 1.5;
      // the world may not render while paused, so poll on a short timer as well
      var n = 0, iv2 = setInterval(function () { try { var dd = D(); if (dd && dd.ctx) guardTick(dd); } catch (e) {} if (++n > 18 || (!UG.on && !UG.watchUntil)) clearInterval(iv2); }, 100);
    }
  }
  function guardTick(d) {
    if (!UG.on && !UG.watchUntil) return;
    var t = now(), c = d.ctx;
    if (UG.watchUntil && !P.on) {
      if (t > UG.watchUntil) UG.watchUntil = 0;
      else if (c.pause && c.pause.open && t - UG.userPause > 2 && typeof c.pause.close === 'function') { try { c.pause.close(); stats.pauseFixes = (stats.pauseFixes || 0) + 1; } catch (e) { note(e); } }
    }
    if (UG.on && !P.on && t > UG.until) {
      var inp = c.input; if (inp && inp.onUnlock === UG.wrap) inp.onUnlock = UG.fn;
      UG.on = false; UG.fn = null; UG.wrap = null;
    }
  }
  function capture() { if (!P.on) return false; P.want = true; return true; }
  function grabCanvas(d) {
    P.want = false;
    var cv = d.ctx.stage.renderer.domElement, url = cv.toDataURL('image/png');
    var bin = atob(url.split(',')[1]), n = bin.length, u8 = new Uint8Array(n);
    for (var i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
    var blob = new Blob([u8], { type: 'image/png' });
    if (P.url) try { URL.revokeObjectURL(P.url); } catch (e) {}
    P.url = URL.createObjectURL(blob);
    var dt = new Date(), pad = function (v) { return (v < 10 ? '0' : '') + v; };
    var name = 'digital-wilds-' + dt.getFullYear() + pad(dt.getMonth() + 1) + pad(dt.getDate()) + '-' + pad(dt.getHours()) + pad(dt.getMinutes()) + pad(dt.getSeconds()) + '.png';
    var out = P.panel && P.panel.querySelector('.out');
    if (out) { out.querySelector('img').src = P.url; var a = out.querySelector('a'); a.href = P.url; a.download = name; a.textContent = 'Save PNG (' + cv.width + '×' + cv.height + ')'; out.classList.add('on'); }
    stats.captures++; stats.lastPhoto = { name: name, w: cv.width, h: cv.height, kb: Math.round(n / 1024) };
    if (dom) { dom.flash.style.transition = 'none'; dom.flash.style.opacity = '0.55'; void dom.flash.offsetWidth; dom.flash.style.transition = ''; dom.flash.style.opacity = '0'; }
    try { var K = window.OASIS && OASIS.Kit; if (K && K.audio && K.audio.tone) K.audio.tone(1400, 0.05, { type: 'square', vol: 0.03 }); } catch (e) {}
  }
  function photoFrame(d, dt, cam) {
    var h = d.hunter, k = P.keys, sp = (k.ShiftLeft || k.ShiftRight ? 14 : 5) * dt;
    var fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
    if (k.KeyW) { P.pivot.x += fx * sp; P.pivot.z += fz * sp; } if (k.KeyS) { P.pivot.x -= fx * sp; P.pivot.z -= fz * sp; }
    if (k.KeyD) { P.pivot.x += rx * sp; P.pivot.z += rz * sp; } if (k.KeyA) { P.pivot.x -= rx * sp; P.pivot.z -= rz * sp; }
    if (k.KeyE) P.pivot.y += sp; if (k.KeyQ) P.pivot.y -= sp;
    if (k.ArrowLeft) P.yaw += dt * 1.2; if (k.ArrowRight) P.yaw -= dt * 1.2;
    if (k.ArrowUp) P.pitch = clamp(P.pitch + dt, -1.2, 1.45); if (k.ArrowDown) P.pitch = clamp(P.pitch - dt, -1.2, 1.45);
    var hc = tB.set(h.pos.x, h.pos.y + 1.2, h.pos.z);
    tA.copy(P.pivot).sub(hc); if (tA.length() > LIMIT) P.pivot.copy(hc).addScaledVector(tA.normalize(), LIMIT);
    P.pivot.y = Math.max(P.pivot.y, ground(P.pivot.x, P.pivot.z) + 0.2);
    var cp = Math.cos(P.pitch);
    tC.set(P.pivot.x + Math.sin(P.yaw) * cp * P.dist, P.pivot.y + Math.sin(P.pitch) * P.dist, P.pivot.z + Math.cos(P.yaw) * cp * P.dist);
    tA.copy(tC).sub(hc); if (tA.length() > LIMIT) tC.copy(hc).addScaledVector(tA.normalize(), LIMIT);
    tC.y = Math.max(tC.y, ground(tC.x, tC.z) + 0.3);
    cam.position.copy(tC);
    lookQuat(tC, P.pivot, shQ);
    if (P.roll) shQ.multiply(rollQ.setFromAxisAngle(ZAX, P.roll * Math.PI / 180));
    cam.quaternion.copy(shQ);
  }

  /* ------------------------------------------------------------ render wrapper: set -> render -> restore */
  var saved = { on: false, fov: 0, u: {} }, savedTint = new V3(), savedLift = new V3();
  function before(dt) {
    var d = D(); if (!d || !d.ctx || !d.ctx.camera) return false;
    var t0 = performance.now(), cam = d.ctx.camera, g = grade(d);
    guardTick(d);
    if (!P.on) watch(d, dt, cam);
    var fovNow = null, look = null;
    if (P.on) { photoFrame(d, dt, cam); fovNow = P.fov; look = 'photo'; }
    else if (C.shot && shotFrame(C.shot, dt, cam, d)) { fovNow = C.shot.fovNow; look = C.shot.kind; }
    saved.on = false;
    if (look) {
      cam.updateMatrixWorld();
      saved.on = true; saved.fov = cam.fov;
      if (fovNow != null && Math.abs(fovNow - cam.fov) > 0.01) { cam.fov = fovNow; cam.updateProjectionMatrix(); }
      if (g) {
        saved.u.e = g.uExposure.value; saved.u.s = g.uSat.value; saved.u.c = g.uContrast.value; saved.u.v = g.uVignette.value; saved.u.g = g.uGrain.value;
        savedTint.copy(g.uTint.value); savedLift.copy(g.uLift.value);
        if (look === 'photo') {
          var F = FILTERS[P.filter] || FILTERS.neutral;
          g.uExposure.value = saved.u.e * Math.pow(2, P.ev); g.uSat.value = saved.u.s * F.sat; g.uContrast.value = saved.u.c + F.con;
          g.uVignette.value = P.vig; g.uGrain.value = P.grain;
          g.uTint.value.set(savedTint.x * F.tint[0], savedTint.y * F.tint[1], savedTint.z * F.tint[2]);
          g.uLift.value.set(savedLift.x + F.lift[0], savedLift.y + F.lift[1], savedLift.z + F.lift[2]);
        } else {
          var w = C.shot ? C.shot.w : 0;
          g.uVignette.value = saved.u.v + 0.14 * w; g.uContrast.value = saved.u.c + 0.05 * w; g.uSat.value = saved.u.s * (1 - 0.07 * w);
        }
      }
    }
    var ms = performance.now() - t0; stats.cpuMs += (ms - stats.cpuMs) * 0.05;
    return saved.on;
  }
  function after() {
    var d = D(); if (!d || !d.ctx) return;
    if (P.on && P.want) { try { grabCanvas(d); } catch (e) { P.want = false; note(e); } }
    var cam = d.ctx.camera, g = grade(d);
    if (Math.abs(cam.fov - saved.fov) > 0.001) { cam.fov = saved.fov; cam.updateProjectionMatrix(); }
    if (g) {
      g.uExposure.value = saved.u.e; g.uSat.value = saved.u.s; g.uContrast.value = saved.u.c; g.uVignette.value = saved.u.v; g.uGrain.value = saved.u.g;
      g.uTint.value.copy(savedTint); g.uLift.value.copy(savedLift);
    }
    saved.on = false;
  }

  /* ------------------------------------------------------------ input (capture phase, only consumes while a shot / photo mode owns it) */
  function typing(e) { var t = e.target; if (!t) return false; var tn = t.tagName; return (tn === 'INPUT' && t.type !== 'range') || tn === 'TEXTAREA' || tn === 'SELECT' || t.isContentEditable; }
  function eat(e) { e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); }
  function onCanvas(e) { var d = D(), cv = d && d.ctx && d.ctx.stage && d.ctx.stage.renderer && d.ctx.stage.renderer.domElement; return e.target === cv || e.target === document.body || e.target === document.documentElement; }
  window.addEventListener('keydown', function (e) {
    try {
      if (typing(e)) return;
      if (!P.on && (e.code === 'Escape' || e.code === 'KeyP')) UG.userPause = now();
      // key auto-repeat of the Esc/V that just closed photo mode must not reach the kit (it would toggle pause)
      if (!P.on && relock.pending && e.repeat && (e.code === 'Escape' || e.code === PHOTO_KEY)) { eat(e); return; }
      if (P.on) {
        if (e.code === 'Escape' || e.code === PHOTO_KEY) photo(false, true);
        else if (e.code === 'Enter' || e.code === 'Space') { if (!e.repeat) capture(); }
        else if (e.code === 'KeyH') { if (P.panel) P.panel.classList.toggle('min'); }
        else if (/^Digit[1-4]$/.test(e.code)) setFilter(Object.keys(FILTERS)[+e.code.slice(5) - 1]);
        else if (e.code === 'BracketLeft') { P.fov = clamp(P.fov - 2, 18, 100); syncPanel(); }
        else if (e.code === 'BracketRight') { P.fov = clamp(P.fov + 2, 18, 100); syncPanel(); }
        else P.keys[e.code] = true;
        eat(e); return;
      }
      if (C.shot && C.shot.kind === 'intro') {
        // V while a skipped intro is fading out: cut the fade and open photo mode right away (was swallowed)
        if (e.code === PHOTO_KEY && C.shot.ending && !e.repeat) endShot();
        else { if (!C.shot.ending && C.shot.t > 0.25) skipShot(); eat(e); return; }
      }
      if (e.code === PHOTO_KEY && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey) {
        var d = D(); if (d && d.ctx && !d.ctx.uiMode && !d.ctx.paused) { eat(e); photo(true); }
      }
    } catch (er) { note(er); }
  }, true);
  window.addEventListener('keyup', function (e) {
    if (P.on && !typing(e)) { P.keys[e.code] = false; eat(e); return; }
    if (relock.pending && (e.code === 'Escape' || e.code === PHOTO_KEY)) { clearTimeout(relock.t); relock.t = setTimeout(relockNow, 60); }
  }, true);
  window.addEventListener('mousedown', function (e) {
    try {
      if (P.on) { if (onCanvas(e)) { P.drag = { b: e.button, x: e.clientX, y: e.clientY }; eat(e); } return; }
      if (C.shot && C.shot.kind === 'intro') { if (!C.shot.ending && C.shot.t > 0.25) skipShot(); eat(e); }
    } catch (er) { note(er); }
  }, true);
  window.addEventListener('mousemove', function (e) {
    if (!P.on || !P.drag) return;
    var dx = e.clientX - P.drag.x, dy = e.clientY - P.drag.y; P.drag.x = e.clientX; P.drag.y = e.clientY;
    if (P.drag.b === 0) { P.yaw -= dx * 0.006; P.pitch = clamp(P.pitch + dy * 0.005, -1.2, 1.45); }
    else { var s = P.dist * 0.0022, rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw); P.pivot.x -= rx * dx * s; P.pivot.z -= rz * dx * s; P.pivot.y += dy * s; }
  }, true);
  window.addEventListener('mouseup', function (e) { if (P.on && P.drag) { P.drag = null; if (onCanvas(e)) eat(e); } }, true);
  window.addEventListener('contextmenu', function (e) { if (P.on && onCanvas(e)) e.preventDefault(); }, true);
  window.addEventListener('wheel', function (e) { if (P.on && onCanvas(e)) { P.dist = clamp(P.dist * (e.deltaY > 0 ? 1.1 : 0.9), 0.8, LIMIT); eat(e); } }, { capture: true, passive: false });
  window.addEventListener('blur', function () { P.keys = {}; P.drag = null; });

  /* ------------------------------------------------------------ public API */
  var API = DW.cine = {
    __real: true,
    intro: function (m) {
      var d = D(); if (!d) return 'not ready';
      var isV = false;
      if (m === 'vharkhal' || (m && m === d.mon)) { m = d.mon; isV = true; }
      if (!m) { var best = null, bd = 1e9, h = d.hunter; (d.eco && d.eco.monsters || []).forEach(function (a) { if (!a.alive || a.dormant || a.tamed) return; var dd = a.pos.distanceTo(h.pos); if (dd < bd) { bd = dd; best = a; } }); m = best; }
      if (!m || !m.pos) return 'no monster';
      var s = startShot('intro', m, isV, true);
      return s ? s.sp.name : 'blocked';
    },
    finale: function (m) { var d = D(); if (!d) return 'not ready'; var isV = !m || m === 'vharkhal' || m === d.mon; var s = startShot('finale', isV ? d.mon : m, isV); return s ? s.sp.name : 'blocked'; },
    skip: skipShot,
    muted: false,   // tests / harness: DWDBG.cine.mute(true) stops automatic first-sighting intros (forced intro() still works)
    mute: function (on) { API.muted = on !== false; if (API.muted && C.shot && C.shot.kind === 'intro') skipShot(); return API.muted; },
    photo: photo,
    capture: capture,
    filter: setFilter,
    set: function (o) { if (o) Object.keys(o).forEach(function (k) { if (k in P && typeof P[k] === typeof o[k]) P[k] = o[k]; }); if (o && 'slow' in o) setSlow(o.slow); syncPanel(); return { filter: P.filter, ev: P.ev, vig: P.vig, grain: P.grain, fov: P.fov, roll: P.roll, slow: P.slow }; },
    reset: function () { store.seen = {}; persist(); return 'cine: seen species cleared'; },
    seen: function () { return Object.keys(store.seen); },
    get active() { return C.shot ? C.shot.kind : P.on ? 'photo' : null; },
    get timeScale() { return C.ts; },
    key: PHOTO_KEY,
    stats: function () { var o = {}; Object.keys(stats).forEach(function (k) { o[k] = stats[k]; }); o.cpuMs = +stats.cpuMs.toFixed(3); o.active = API.active; o.ts = +C.ts.toFixed(2); o.seen = Object.keys(store.seen).length; o.photo = P.on; o.hudHidden = !!(document.body && document.body.classList.contains('dwc-nohud')); return o; }
  };

  /* ------------------------------------------------------------ install (waits for main.js; prefers to wrap after fx.js so its camera is ours) */
  var t0 = now();
  function install() {
    try {
      var d = D(); if (!d || !d.ctx || !d.ctx.stage || !d.ctx.camera) return false;
      var st = d.ctx.stage;
      if (!st.__dwfx && now() - t0 < 6) return false;
      if (!st.__dwcine) {
        var base = st.render;
        st.render = function () {
          var pre = false;
          try { pre = before(arguments[0] || 0.016); } catch (e) { note(e); }
          try { return base.apply(this, arguments); }
          finally { if (pre) { try { after(); } catch (e2) { note(e2); } } }
        };
        st.__dwcine = true;
      }
      wrapUpd(d.hunter); wrapUpd(d.bird); wrapUpd(d.mon); wrapUpd(d.eco);
      if (d.cine !== API) d.cine = API;
      buildDom();
      return true;
    } catch (e) { note(e); return false; }
  }
  var iv = setInterval(function () { if (install()) { clearInterval(iv); setInterval(install, 1500); } }, 250);
})();
