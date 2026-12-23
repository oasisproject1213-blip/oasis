/* =====================================================================================
   DIGITAL WILDS · main: wiring, third-person camera, HUD, camps, forge, rewards.
   Frame order: land/weather -> hunter -> Skiprunner -> Vharkhal -> ecosystem -> camera -> HUD.

   The world: 9 biomes (biomes.js + land.js), ~150 species (bestiary.js), bodies and GPU
   animation (creatures.js), the living food chain and every monster's brain (ecosystem.js),
   the Field Guide and map (guide.js). The Vharkhal keeps its own hand-built rig (vharkhal.js).

   EXPAND
   - New gear tier:   FORGE below (costs + what it changes)
   - New material:    MATS + carve drops
   - New species:     one line in dw/bestiary.js. It spawns, lives, and joins the Field Guide.
   ===================================================================================== */
(function () {
  'use strict';
  var K = OASIS.Kit, DW = window.DW, S = OASIS.settings, U = OASIS.util, PI = Math.PI;
  var land, hunter, bird, mon, eco, guide, bars = {}, ui = {}, save, cam = { yaw: 0.9, pitch: 0.28, dist: 5.6, zoom: 1, shoulder: 0 };
  var hitstop = 0, faints = 0, deadT = 0, focusOn = false, tutWound = false, respawnT = 0;
  var V3 = THREE.Vector3, tmp = new V3(), tmp2 = new V3(), tmp3 = new V3(), aimPoint = new V3(), camTarget = new V3();
  var GLOWC = { none: 0x52f0ff, fire: 0xff7a30, frost: 0x9ad8ff, shock: 0xb48aff, venom: 0x8aff5a };
  var VH = { cx: 0, cz: 0, r: 380, seen: null, seenT: -99, bearings: [], nest: false, lastTrack: new V3(), roarT: 30, studied: 0, read: [] };
  var helpOpen = false, helpEl = null, chartT = 0;
  var lockT = null, lockWound = null, curBiome = -1, scanT = 0, statusFx = { burn: 0, venom: 0, frost: 0, shock: 0 }, lavaT = 0;
  var MATS = { plate: 'Vharkhal Plate', crest: 'Crest Shard', membrane: 'Wing Membrane', spur: 'Chain Spur', gland: 'Storm Gland',
    hide: 'Wild Hide', bone: 'Bone', fang: 'Fang', shell: 'Shell', scale: 'Scale', feather: 'Plume', mhide: 'Monster Hide',
    fire: 'Ember Core', frost: 'Rime Core', shock: 'Volt Core', venom: 'Venom Sac', apex: 'Apex Shard' };
  DW.MATS = MATS;

  /* ---------------------------------------------------------------- PERF: GPU detection, frame governor, profiler
     Weak / integrated GPUs (Intel UHD/HD/Iris, Mali, Adreno, AMD APUs...) get the 'balanced' land + creature tier on the
     'Auto' quality setting and start one governor level down. The governor watches the real (unclamped) frame time and
     steps effects down when frames run long, back up when there is headroom:
       prop LOD distance + view distance, grass density, AO, bloom, shadow-map refresh rate, active-animal radius.
     The kit's own adaptive resolution keeps trading pixels on top of that (Settings > Render scale = Auto). */
  var PERF = DW.PERFCTL = { gpu: '', weak: false, soft: false, level: 0, minLevel: 0, ft: 1 / 60, ms: {}, renderMs: 0, lastT: 0, okT: 0, badT: 0, holdT: 2, frameN: 0, shEvery: 1, lights: [], forced: null };
  var GOV = [   // lod/view/grass are multipliers on DW.QUALITY; eco scales the animal wake radius
    /* Order measured with GPU timer queries on a UHD 620 (720p): prop view distance + LOD is the biggest lever and hides
       in the haze, so it goes first and furthest; grass near the camera is cheap per blade but carries the look, so it
       thins gently and never below ~40%; pixels go last. */
    { lod: 1, view: 1, grass: 1, ao: true, bloom: true, sh: 1, eco: 1 },
    { lod: 0.8, view: 0.9, grass: 0.9, ao: false, bloom: true, sh: 1, eco: 1 },
    { lod: 0.62, view: 0.78, grass: 0.8, ao: false, bloom: false, sh: 2, eco: 0.88 },
    { lod: 0.46, view: 0.66, grass: 0.7, ao: false, bloom: false, sh: 2, eco: 0.76 },
    { lod: 0.34, view: 0.58, grass: 0.62, ao: false, bloom: false, sh: 3, eco: 0.66 },
    { lod: 0.28, view: 0.52, grass: 0.55, ao: false, bloom: false, sh: 4, eco: 0.6 },
    // only once every other effect is shed does the governor trade pixels, and never below ~75% (see perfDpr)
    { lod: 0.26, view: 0.5, grass: 0.5, ao: false, bloom: false, sh: 4, eco: 0.56, px: 0.9 },
    { lod: 0.24, view: 0.48, grass: 0.45, ao: false, bloom: false, sh: 5, eco: 0.52, px: 0.82 },
    { lod: 0.22, view: 0.46, grass: 0.4, ao: false, bloom: false, sh: 6, eco: 0.5, px: 0.75 }
  ];
  /* Resolution. With Settings > Render scale on Auto, the Wilds takes the render scale over from the kit (whose adaptive
     scale drops to 55% and made everything blocky on integrated GPUs) and drives it from the governor instead:
     effects go first, pixels last, and the internal resolution never falls below 75% of the window (FXAA + sharpening
     run on top). On weak GPUs with Auto graphics the pixel count is also capped at ~1280x720 worth (1600x900 -> 0.8),
     floored at the same 75%. A fixed Render scale picked by the player is respected as is. Strong GPUs are untouched. */
  var PX_FLOOR = 0.75;
  function resLock(c) {
    var rs = S.get('renderScale'); PERF.ownRes = rs === 'auto' || rs == null;
    if (PERF.ownRes && OASIS.emit) OASIS.emit('settings', { key: 'renderScale', value: 1, _dw: true });   // kit: fixed 100%, its adaptive loop off (not saved)
  }
  function perfDpr(c) {
    var st = c.stage; if (!st.setMaxDpr || PERF.baseDpr == null) return;
    var budget = PERF.weak && PERF.autoGfx ? Math.min(1, Math.sqrt(1280 * 720 / Math.max(1, st.width * st.height))) : 1;
    var want = PERF.baseDpr * budget * (PERF.ownRes ? GOV[PERF.level].px || 1 : 1);
    want = Math.max(want, Math.min(PERF.baseDpr, PX_FLOOR));
    if (Math.abs(want - (PERF.dpr || 0)) > 0.005) {
      PERF.dpr = want; st.setMaxDpr(want);
      // the kit only refreshes FXAA's texel size on window resizes: keep it matched to the new buffer size
      var fx = DW.look && DW.look.passes && DW.look.passes.fxaa, pr = st.renderer.getPixelRatio();
      if (fx) { fx.uniforms.uRes.value.set(st.width * pr, st.height * pr); if (fx.uniforms.uSharp) fx.uniforms.uSharp.value = pr < 0.95 ? 0.4 : 0.25; }
    }
  }
  function gpuName(r) { try { var gl = r.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch (er) { return ''; } }
  function perfDetect(c) {
    var n = PERF.gpu = gpuName(c.stage.renderer);
    PERF.soft = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(n);
    PERF.weak = PERF.soft || (/Intel|Mali|Adreno|PowerVR|Apple GPU|VideoCore|Vivante|Tegra|Radeon\(TM\) Graphics|Radeon Graphics|Radeon Vega|Vega \d+ Graphics/i.test(n) && !/Intel\(R\) Arc|Arc\(TM\)| Arc /i.test(n));
    var auto = (S.get('quality') || 'auto') === 'auto';
    if (auto && PERF.weak) c.stage.tier = PERF.soft ? 'low' : (c.stage.tier === 'low' ? 'low' : 'balanced');   // in-world only: nothing is saved
    // integrated GPUs start mid-table (they land around level 4-6 on a UHD 620) so the first seconds aren't a slide show;
    // the governor climbs back up within ~4 s per level when there is headroom (Iris Xe, Apple GPUs...)
    PERF.minLevel = 0; PERF.level = auto && PERF.weak ? (PERF.soft ? 5 : 3) : 0;
  }
  function perfApply(c) {
    var L = GOV[PERF.level], P = DW.perf || (DW.perf = {});
    P.lod = L.lod; P.view = L.view; P.grass = L.grass;
    if (eco && eco.Q && eco.Q0) { eco.Q.act = eco.Q0.act * L.eco; eco.Q.deact = eco.Q0.deact * L.eco; }
    var lk = DW.look;
    if (lk) {
      if (!L.ao && lk.tier !== 'low') { lk._govTier = lk.tier; lk.tier = 'low'; }          // look.js reads its tier each frame: AO off, no shader rebuild
      else if (L.ao && lk._govTier) { lk.tier = lk._govTier; lk._govTier = null; }
    }
    var bl = c.stage.bloom;
    if (!L.bloom && bl.enabled) { bl.enabled = false; PERF.bloomOff = true; }
    else if (L.bloom && PERF.bloomOff) { bl.enabled = true; PERF.bloomOff = false; }
    PERF.shEvery = L.sh; c.stage.renderer.shadowMap.autoUpdate = L.sh <= 1;
    perfDpr(c);
    if (land && land.refreshProps) land.refreshProps(c.camera.position);
  }
  function perfFrame(c) {
    var now = performance.now(), raw = PERF.lastT ? (now - PERF.lastT) / 1000 : 1 / 60; PERF.lastT = now; PERF.frameN++;
    if (PERF.shEvery > 1 && PERF.frameN % PERF.shEvery === 0) c.stage.renderer.shadowMap.needsUpdate = true;
    if (raw > 0.4 || c.paused || c.uiMode) { PERF.okT = PERF.badT = 0; return; }   // hidden tab, menus, hitches: don't judge
    PERF.ft += (Math.min(raw, 1 / 15) - PERF.ft) * 0.06;   // one-off CPU hitches (a species being sculpted, a land streaming in) are not a GPU verdict
    PERF.holdT -= raw; if (PERF.forced != null || PERF.holdT > 0) return;
    // down below ~31 fps, up above ~37: one level is a ~10-15% step, so the band is wide enough not to flap
    if (PERF.ft > 1 / 31) { PERF.badT += raw; PERF.okT = 0; } else if (PERF.ft < 1 / 37) { PERF.okT += raw; PERF.badT = 0; } else { PERF.okT = Math.max(0, PERF.okT - raw * 0.5); PERF.badT = 0; }
    var tNow = now / 1000, cool = PERF.cool || (PERF.cool = {});
    if (PERF.badT > (PERF.ft > 1 / 22 ? 0.6 : 1.2) && PERF.level < GOV.length - 1) {   // far too slow: step down twice as fast
      // stepping straight back down after a recovery: that level is too heavy here, don't retry it for a while (1 min, then 2, 4...)
      if (PERF.upAt && tNow - PERF.upAt < 6) { var cd = cool[PERF.level] || { n: 0 }; cd.n++; cd.until = tNow + 60 * Math.pow(2, cd.n - 1); cool[PERF.level] = cd; }
      PERF.level++; PERF.badT = 0; PERF.holdT = 1.5; PERF.upAt = 0; perfApply(c);
    } else if (PERF.okT > 4 && PERF.level > PERF.minLevel && !(cool[PERF.level - 1] && tNow < cool[PERF.level - 1].until)) {
      PERF.level--; PERF.okT = 0; PERF.holdT = 2.5; PERF.upAt = tNow; perfApply(c);
    }
  }
  /* camp fires: 9 point lights cost every lit pixel ~20% on integrated GPUs. Keep a fixed pool (no shader rebuilds)
     and move it to the nearest camps; land.js still animates each camp's flicker on the (detached) originals. */
  function firePool(c, n) {
    DW.camps.forEach(function (cp) { if (cp.fireLight.parent) cp.fireLight.parent.remove(cp.fireLight); });
    for (var i = 0; i < n; i++) { var L = new THREE.PointLight(0xff8a40, 0, 18, 2); c.scene.add(L); PERF.lights.push(L); }
  }
  var fireOrder = [];
  function fireTick(camera) {
    if (!PERF.lights.length) return;
    if (PERF.frameN % 15 === 0 || !fireOrder.length) fireOrder = DW.camps.slice().sort(function (a, b) { return Math.hypot(a.x - camera.position.x, a.z - camera.position.z) - Math.hypot(b.x - camera.position.x, b.z - camera.position.z); });
    PERF.lights.forEach(function (L, i) {
      var cp = fireOrder[i]; if (!cp) { L.intensity = 0; return; }
      var d = Math.hypot(cp.x - camera.position.x, cp.z - camera.position.z);
      L.position.set(cp.x, cp.y + 1.2, cp.z + 2); L.intensity = cp.fireLight.intensity * U.clamp((170 - d) / 50, 0, 1);
    });
  }
  /* per-stage CPU time: a smoothed average (one-off stalls such as first-time map builds are clamped so they don't
     dominate it for minutes) plus the worst single sample in PERF.peak */
  function prof(k, t0, al) { var v = performance.now() - t0, m = PERF.ms, pk = PERF.peak || (PERF.peak = {}); if (!(pk[k] >= v)) pk[k] = v; v = Math.min(v, 33); m[k] = m[k] == null ? v : m[k] + (v - m[k]) * (al || 0.05); return performance.now(); }

  var CONTROLS = '<b>W A S D</b><span>move</span><b>Mouse</b><span>camera</span><b>Shift</b><span>sprint (stamina)</span><b>Space</b><span>dodge roll · jump when riding</span>' +
    '<b>Left mouse</b><span>Cleaver combo · hold to charge (3 levels) · fire the Arc Caster</span><b>Right mouse</b><span>Keen Sight: lock on, wounds glow. Left mouse on a wound = Rend Strike</span>' +
    '<b>Q</b><span>switch Cleaver / Arc Caster</span><b>F</b><span>whistle, mount or dismount the Skiprunner</span><b>E</b><span>gather · carve · study tracks · use the camp</span><b>R</b><span>drink a potion</span>' +
    '<b>B</b><span>Field Guide (every species you have found)</span><b>M</b><span>map · fast travel between camps</span>' +
    '<b>J</b><span>hunter\'s journal · research · Hunter Rank</span><b>L</b><span>expedition board (at a camp)</span>' +
    '<b>V</b><span>photo mode</span><b>G</b><span>hold near a calm animal: Hearthbond</span>' +
    '<b>Alt + M</b><span>multiplayer</span>' +
    '<b>Mouse wheel</b><span>camera distance</span><b>Esc / P</b><span>pause</span>';

  /* ---------------------------------------------------------------- toast queue
     One queue for every HUD toast: max 2 on screen, duplicates merge (×2), the rest wait their turn. Banners
     (hud.center: rank-up, field event, new land...) wait until the toasts have cleared, so the top of the
     screen never stacks four deep. Modules call DW.toast(html, kind, ms); toasts posted the old way through
     ctx.hud.toast are picked out of the kit's toast row as they arrive (a DOM observer, nothing is patched)
     and fed through the same queue. */
  var TQ = { q: [], vis: [], cq: [], max: 2, box: null, ctr: null, clone: null, cBusy: 0, stats: { shown: 0, merged: 0, dropped: 0, banners: 0, held: 0 } };
  function tqNow() { return performance.now(); }
  function tqKey(html) { return String(html).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().toLowerCase(); }
  function tqBadge(t) { if (!t.el) return; var b = t.el.querySelector('.dwq-n'); if (!b) { b = document.createElement('em'); b.className = 'dwq-n'; t.el.appendChild(b); } b.textContent = '×' + t.n; }
  function toast(html, kind, ms) {
    try {
      if (html == null || html === '') return false; html = String(html);
      var key = tqKey(html), i, t, now = tqNow(); if (!key) return false;
      for (i = 0; i < TQ.vis.length; i++) if (TQ.vis[i].key === key) { t = TQ.vis[i]; t.n++; tqBadge(t); tqArm(t, Math.max(t.left(), 1800)); TQ.stats.merged++; return true; }
      for (i = 0; i < TQ.q.length; i++) if (TQ.q[i].key === key) { TQ.q[i].n++; TQ.stats.merged++; return true; }
      var len = key.length;
      TQ.q.push({ html: html, kind: kind || '', key: key, n: 1, t0: now, ms: ms || U.clamp(2200 + len * 28, 2800, 5600) });
      // too many waiting: drop the oldest plain note (warnings and rewards are kept)
      while (TQ.q.length > 6) { var di = -1; for (i = 0; i < TQ.q.length; i++) if (!/warn|good/.test(TQ.q[i].kind)) { di = i; break; } TQ.q.splice(di < 0 ? 0 : di, 1); TQ.stats.dropped++; }
      tqPump(); return true;
    } catch (e) { return false; }
  }
  function tqArm(t, ms) {
    clearTimeout(t.tm); t.end = tqNow() + ms;
    t.tm = setTimeout(function () { if (t.el) t.el.classList.add('out'); setTimeout(function () { if (t.el && t.el.parentNode) t.el.parentNode.removeChild(t.el); var k = TQ.vis.indexOf(t); if (k >= 0) TQ.vis.splice(k, 1); tqPump(); }, 450); }, ms);
  }
  function tqPump() {
    if (!TQ.box) return;
    var now = tqNow();
    while (TQ.vis.length < TQ.max && TQ.q.length) {
      var t = TQ.q.shift();
      if (now - t.t0 > 16000 && !/warn|good/.test(t.kind)) { TQ.stats.dropped++; continue; }   // stale chatter
      var el = document.createElement('div'); el.className = 'k-toast dwq ' + t.kind; el.setAttribute('data-dwq', '1'); el.innerHTML = t.html;
      t.el = el; t.left = function () { return Math.max(0, this.end - tqNow()); };
      TQ.box.appendChild(el); TQ.vis.push(t); if (t.n > 1) tqBadge(t);
      tqArm(t, TQ.q.length >= 2 ? Math.max(2400, t.ms * 0.75) : t.ms);   // under pressure each note gets a little less time
      TQ.stats.shown++;
    }
    tqBanner();
  }
  /* a banner waits while toasts are up (at most ~7 s), then plays in a copy of the kit's banner element */
  function tqBanner() {
    if (!TQ.cq.length || TQ.cBusy > tqNow()) return;
    var b = TQ.cq[0];
    if (ctx && (ctx.paused || ctx.uiMode)) b.t0 = tqNow();   // behind a menu or the help card: the wait starts once play resumes
    var waited = tqNow() - b.t0;
    if ((TQ.vis.length || TQ.q.length || (ctx && (ctx.paused || ctx.uiMode))) && waited < 10000) { clearTimeout(TQ.cT); TQ.cT = setTimeout(tqBanner, 400); return; }
    TQ.cq.shift();
    var c = TQ.clone; if (!c) return;
    c.querySelector('small').textContent = b.small; c.querySelector('b').textContent = b.big;
    c.classList.remove('on'); void c.offsetWidth; c.classList.add('on'); TQ.stats.banners++;
    TQ.cBusy = tqNow() + 3300;
    clearTimeout(TQ.cOff); TQ.cOff = setTimeout(function () { c.classList.remove('on'); tqBanner(); }, 3300);
  }
  function tqInit(c) {
    try {
      var root = c.hud && c.hud.root; if (!root || typeof MutationObserver === 'undefined') return;
      TQ.box = root.querySelector('.k-toasts'); TQ.ctr = root.querySelector('.k-center');
      if (TQ.ctr) { TQ.clone = TQ.ctr.cloneNode(true); TQ.clone.classList.remove('on'); TQ.clone.classList.add('dwq-center'); TQ.ctr.parentNode.insertBefore(TQ.clone, TQ.ctr.nextSibling); }
      if (TQ.box) new MutationObserver(function (recs) {
        recs.forEach(function (r) {
          for (var i = 0; i < r.addedNodes.length; i++) {
            var n = r.addedNodes[i]; if (n.nodeType !== 1 || n.getAttribute('data-dwq')) continue;
            var kind = (n.className || '').replace(/\bk-toast\b|\bout\b/g, '').trim(), html = n.innerHTML;
            if (n.parentNode) n.parentNode.removeChild(n);   // the kit's own fade/remove timers then act on a detached node
            toast(html, kind);
          }
        });
      }).observe(TQ.box, { childList: true });
      if (TQ.ctr) new MutationObserver(function () {
        var k = TQ.ctr; if (!k.classList.contains('on')) return;
        var busy = TQ.vis.length || TQ.q.length || TQ.cq.length || TQ.cBusy > tqNow();
        if (!busy) { TQ.cBusy = tqNow() + 3300; return; }   // nothing on screen: let the kit play it now
        var s = k.querySelector('small'), b = k.querySelector('b');
        TQ.cq.push({ small: s ? s.textContent : '', big: b ? b.textContent : '', t0: tqNow() }); TQ.stats.held++;
        k.classList.remove('on');
        tqBanner();
      }).observe(TQ.ctr, { attributes: true, attributeFilter: ['class'] });
    } catch (e) { console.warn('[wilds] toast queue off', e); }
  }
  // queued a microtask late so a DW.toast and a ctx.hud.toast posted in the same moment keep their order
  DW.toast = function (html, kind, ms) { try { Promise.resolve().then(function () { toast(html, kind, ms); }); return true; } catch (e) { return toast(html, kind, ms); } };

  var ctx = K.start({
    id: 'digital-wilds', name: 'DIGITAL WILDS', root: '../../',
    stage: { fov: S.get('fov') || 72, near: 0.1, far: 3200, clear: 0x8a8070, shadows: true, bloom: { strength: 0.4, radius: 0.5, threshold: 1.25 }, grade: { uExposure: 1.0, uSat: 1.16, uContrast: 1.1, uLift: [0.012, 0.006, 0.014], uVignette: 0.3, uCA: 0.0003, uGrain: 0.022 } },
    controls: CONTROLS,
    onEscape: function () { if (helpOpen) { hideHelp(); return true; } if (guide && guide.isOpen()) { guide.close(); return true; } return false; },
    build: build, update: update, ready: ready
  });

  function build(c) {
    var scene = c.scene;
    save = K.save.get('dw', null) || {};
    save.mats = save.mats || {}; Object.keys(MATS).forEach(function (k) { save.mats[k] = save.mats[k] || 0; });
    ['weaponLv', 'armorLv', 'casterLv'].forEach(function (k) { save[k] = save[k] || 1; });
    save.hunts = save.hunts || 0; if (save.potions == null) save.potions = 3;
    save.element = save.element || 'none'; save.guide = save.guide || {}; save.camps = save.camps || { steppe: 1 }; save.biomes = save.biomes || {};
    save.trophies = save.trophies || {}; save.contractsDone = save.contractsDone || 0; save.hunted = save.hunted || {};

    perfDetect(c);
    land = DW.buildLand(c);
    hunter = DW.Hunter(scene); hunter.setLevels(save.weaponLv, save.armorLv, save.casterLv); hunter.hp = hunter.maxHp; hunter.potions = save.potions;
    bird = DW.Bird(scene, hunter);
    mon = DW.Vharkhal(scene);
    eco = DW.Ecosystem(scene, { tier: c.stage.tier, save: save });
    guide = DW.Guide({ ctx: c, save: save, eco: eco, hunter: hunter, mon: mon, mats: MATS, travel: travel, persist: persist, mapExtras: mapExtras, vhText: vhText });
    vhReset(380); VH.nest = !!save.vhNest; hunter.setGlow(GLOWC[save.element] || GLOWC.none);
    cam.yaw = Math.atan2(-(mon.pos.x - hunter.pos.x), -(mon.pos.z - hunter.pos.z)); hunter.yaw = cam.yaw + PI;
    land.prime(hunter.pos); DW.atmoPatchAll(scene);
    // shared OASIS look layer: ambient occlusion, FXAA + sharpening, quality tiers. The Wilds keep their own sky, sun, fog and exposure.
    try { if (K.Look) DW.look = K.Look(c.stage, { sky: false, sun: false, fog: false, autoExposure: false, godrays: false, ao: true, aoRadius: 1.6 }); } catch (e) { console.warn('[wilds] look layer off', e); }
    /* 'Auto' graphics here means MEDIUM on strong PCs (native resolution, half-res AO) and LOW on weak ones:
       the Wilds draws a lot of grass and animals, and a steady frame rate matters more than extra pixels.
       Picking High or Ultra in Settings still gives the full look. */
    if (DW.look && DW.look.setQuality) {
      var lookSQ = DW.look.setQuality;
      DW.look.setQuality = function (t) {
        var auto = !t || t === 'auto'; if (auto) t = c.stage.tier === 'low' ? 'low' : 'medium';
        DW.look._govTier = null; lookSQ(t); PERF.bloomOff = false;
        PERF.baseDpr = { low: 0.75, medium: 1, high: 1.5, ultra: 2 }[t] || 1; PERF.autoGfx = auto; PERF.dpr = -1;   // force perfDpr to re-apply (and re-sync FXAA) over lookSQ's own DPR cap
        if (auto && PERF.weak) c.stage.renderer.shadowMap.type = THREE.PCFShadowMap;   // hard-edged 1-tap PCF: a big saving on integrated GPUs
        if (land) perfApply(c);
      };
      resLock(c);
      DW.look.setQuality(S.get('gfx') || 'auto');
    } else resLock(c);
    OASIS.on('settings', function (s) { if (s._dw || (s.key !== 'renderScale' && s.key !== '*')) return; resLock(c); PERF.dpr = -1; perfDpr(c); });
    firePool(c, PERF.weak ? 1 : 2);
    perfApply(c);
    c.stage.onResize(function () { PERF.dpr = -1; perfDpr(c); });
    // per-frame render timing + draw stats for DWDBG.perf()
    var rinfo = c.stage.renderer.info, baseRender = c.stage.render; rinfo.autoReset = false;
    c.stage.render = function (dt, now) { rinfo.reset(); var t0 = performance.now(); baseRender(dt, now); var v = performance.now() - t0; PERF.renderMs += (v - PERF.renderMs) * 0.05; PERF.calls = rinfo.render.calls; PERF.tris = rinfo.render.triangles; };
    window.DWDBG = { hunter: hunter, bird: bird, mon: mon, eco: eco, guide: guide, cam: cam, weather: DW.weather, ctx: c, save: save, travel: travel, VH: VH, land: land, PERF: PERF, toastQ: TQ,
      inCombat: function () { return inCombat(); },
      /* test helpers (used by the devtools harness and later passes) */
      tp: function (x, z, yaw, pitch, zoom) {
        if (hunter.riding) hunter.dismount(false);
        hunter.pos.set(x, DW.ground(x, z), z); if (hunter.vel) hunter.vel.set(0, 0, 0);
        if (yaw != null) cam.yaw = yaw; if (pitch != null) cam.pitch = pitch; if (zoom != null) cam.zoom = zoom;
        hunter.yaw = cam.yaw + PI; camSm.ok = false; land.prime(hunter.pos); if (land.refreshProps) land.refreshProps(hunter.pos);
        return [Math.round(x), Math.round(z)];
      },
      closeHelp: function () { hideHelp(); return !helpOpen; },
      setTime: function (h) { DW.time.h = ((+h % 24) + 24) % 24; return DW.time.label(); },
      setWeather: function (w) {
        var W = DW.weather;
        if (typeof w === 'number') { W.idx = w; W.t = 0; if (W.onChange) W.onChange(W.phase); } else W.set(String(w).toUpperCase());
        return W.phase;
      },
      biome: function (q) {
        var bi = -1, s = String(q).toLowerCase();
        DW.BIOMES.forEach(function (b, i) { if (bi < 0 && (i === +q && s !== '' || b.id === s || b.name.toLowerCase().indexOf(s) >= 0)) bi = i; });
        if (bi < 0) return 'unknown biome: ' + q + ' (try ' + DW.BIOMES.map(function (b) { return b.id; }).join(', ') + ')';
        var cp = DW.camps.filter(function (k) { return k.biome === bi; })[0], B = DW.BIOMES[bi];
        var x = cp ? cp.x + 4 : B.c[0], z = cp ? cp.z - 14 : B.c[1];
        var dx = B.c[0] - x, dz = B.c[1] - z; if (Math.hypot(dx, dz) < 30) { dx = 0; dz = -1; }   // face into the land, away from camp
        window.DWDBG.tp(x, z, Math.atan2(-dx, -dz), 0.1, 1.1);
        return B.id + ' · ' + B.name;
      },
      perf: function () {
        var st = c.stage, o = { fps: +(1 / PERF.ft).toFixed(1), frameMs: +(PERF.ft * 1000).toFixed(1), renderCpuMs: +PERF.renderMs.toFixed(1), calls: PERF.calls, tris: PERF.tris,
          scale: +st.scale.toFixed(2), pixelRatio: +st.renderer.getPixelRatio().toFixed(2), level: PERF.level, gpu: PERF.gpu, weak: PERF.weak, tier: st.tier, look: DW.look && DW.look.tier, bloom: st.bloom.enabled,
          programs: st.renderer.info.programs.length, geometries: st.renderer.info.memory.geometries, textures: st.renderer.info.memory.textures, ms: {} };
        Object.keys(PERF.ms).forEach(function (k) { o.ms[k] = +PERF.ms[k].toFixed(2); });
        return o;
      },
      /* pin the governor at a level (0 best .. 4 fastest), or null to let it run */
      govern: function (lv) { PERF.forced = lv == null ? null : U.clamp(lv | 0, 0, GOV.length - 1); if (PERF.forced != null) { PERF.level = PERF.forced; perfApply(c); } return PERF.level; },
      /* time n redraws of the HUD chart (ms per draw) */
      chartBench: function (n) { n = n || 10; var t0 = performance.now(); for (var i = 0; i < n; i++) drawChart(); return +((performance.now() - t0) / n).toFixed(2); }
    };

    hunter.onHit = onHit;
    hunter.onNote = function (t) { c.hud.toast(U.esc(t)); };
    bird.onLeapHit = function (p, dmg) {
      tmp.set(p.x, p.y + 1.5, p.z);
      var col = mon.alive ? mon.sphereNear(tmp, 4) : null; if (col) { onHit({ c: col, point: col.wp.clone() }, dmg * hunter.damageMul(), 'leap'); return; }
      col = eco.sphereNear(tmp, 4); if (col && !(col.mon && col.mon.tamed)) onHit({ c: col, mon: col.mon, point: col.wp.clone() }, dmg * hunter.damageMul(), 'leap');
    };
    mon.onEvent = function (n, d) { monsterEvent(n, mon, d, true); };
    mon.onPlayerHit = function () { c.shake = Math.max(c.shake, 0.5); c.stage.grade.uniforms.uDamage.value = 0.8; addStatus('shock', 0.5); };
    eco.onEvent = function (n, a, d) { monsterEvent(n, a, d, false); };
    eco.onPlayerHit = function (dmg, el) { c.shake = Math.max(c.shake, Math.min(0.7, dmg / 40)); c.stage.grade.uniforms.uDamage.value = Math.min(0.8, 0.3 + dmg / 50); if (el && el !== 'none') addStatus(el, 1); };
    eco.onClashHit = function () { c.shake = Math.max(c.shake, 0.35); };
    DW.weather.onChange = function (id) {
      var t = { BLOOM: ['the land blooms', 'BLOOM'], WANE: ['the wind turns', 'WANE'], TEMPEST: ['the storm hunts the open ground', 'TEMPEST'] }[id];
      c.hud.center(t[0], t[1], 2600); K.audio.tone(id === 'TEMPEST' ? 110 : 330, 1.2, { type: 'sine', vol: 0.06, slide: id === 'TEMPEST' ? 70 : 440 });
    };
    DW.weather.onStrike = function (x, z, r) {
      if (Math.hypot(hunter.pos.x - x, hunter.pos.z - z) < r && !hunter.riding) { hunter.hurt(32, { x: x, z: z }, 2); addStatus('shock', 1); }
      if (bird.state === 'ride' && Math.hypot(bird.pos.x - x, bird.pos.z - z) < r) hunter.hurt(32, { x: x, z: z }, 2);
      var res = mon.struck(x, z, r); if (res) { c.hud.toast('<b>Lightning struck the Vharkhal!</b> It\'s stunned'); number(mon.lockPt, res.dmg, 'storm'); }
    };
    bars.hp = c.hud.bar('hp', 'HEALTH', '#7dffb2'); bars.st = c.hud.bar('st', 'STAMINA', '#ffd36e');
    tqInit(c);
    c.hud.compass(false);   // the top bar is the hunter's chart now (see drawChart)
    var w = document.createElement('div'); w.id = 'dw-hud';
    w.innerHTML = '<div id="dw-mon"><div class="n"><b></b><em></em></div><div class="meta"></div><div class="hp"><i></i><u></u></div><div class="parts"></div></div>' +
      '<div id="dw-wx"><b></b><small></small><div class="t"><i></i></div><div class="clk"></div></div>' +
      '<div id="dw-gear"><div class="wpn"><span class="ic"></span><div><b></b><small></small></div></div><div class="pips"></div><div class="row"><span class="pot"></span><span class="mnt"></span></div></div>' +
      '<div id="dw-status"></div><div id="dw-nums"></div><div id="dw-focus"></div><div id="dw-lock"><i></i><b></b></div>' +
      '<div id="dw-chart" title="Open the full map (M)"><canvas width="880" height="340"></canvas><div class="cap"><b></b><span></span></div><i class="hint">M · full map</i></div>' +
      '<button id="dw-helpbtn" title="How to play (H)" aria-label="How to play">?</button>';
    document.body.appendChild(w);
    ['mon', 'wx', 'gear', 'nums', 'focus', 'status', 'chart', 'helpbtn', 'lock'].forEach(function (k) { ui[k] = document.getElementById('dw-' + k); });
    /* CPU-backed chart canvas (~0.5 ms a redraw). Its first draw of a frame used to measure 6-12 ms: that was not the
       chart but the forced document style recalc (ctx.font needs the canvas's computed style), which in turn was the
       OASIS tray's ever-running orb animations (see dw.css: paused in the world). The code takes 1..n buffers. */
    ui.chartCs = [].slice.call(ui.chart.querySelectorAll('canvas')); ui.chartI = 0;
    ui.chartGs = ui.chartCs.map(function (cv) { return cv.getContext('2d', { willReadFrequently: true }); });
    ui.chartC = ui.chartCs[0];
    ui.chart.addEventListener('click', function () { if (!helpOpen) guide.openMap(); });
    ui.helpbtn.addEventListener('click', function (e) { e.stopPropagation(); showHelp(); });
    buildHelp();
    c.stage.canvas = c.stage.renderer.domElement;
    c.stage.renderer.domElement.addEventListener('wheel', function (e) { cam.zoom = U.clamp(cam.zoom + Math.sign(e.deltaY) * 0.12, 0.6, 1.8); }, { passive: true });
    setInterval(persist, 5000); window.addEventListener('beforeunload', persist);
  }
  /* shader warm-up watcher (round 10). The kit compiles every shader the first frame needs in parallel before play
     (stage.prepare), but much of DIGITAL WILDS joins the scene after that: the hunter's weapons (parented on the first
     update), the first creatures sculpted in the background, the forest-kit pines, the world gate, monsters on first
     sight. Each of those used to compile one at a time on the frame it was first drawn (seconds of freeze on Intel /
     AMD laptop chips under D3D). Now, just before each draw, if a visible object holds a material with no program yet,
     the kit's parallel prepare runs for the scene instead (only new shaders are built) and that frame is held, not
     blocked, while the driver works. A material still without a program after two tries is left alone, so nothing
     loops. Checks every frame for the first two minutes, then every tenth frame. Same shaders, same picture. */
  function warmWatch(c) {
    var st = c.stage, R = st.renderer, props = R.properties, tried = new Map(), runs = 0, fr = 0, t0 = performance.now(), draw = st.render;
    if (!st.prepare || st._dwWarm) return; st._dwWarm = true;
    function need() {
      var hit = false;
      try {
        c.scene.traverseVisible(function (o) {
          if (hit || !o.material) return;
          var ms = Array.isArray(o.material) ? o.material : [o.material];
          for (var i = 0; i < ms.length; i++) { var m = ms[i], pr = props.get(m), n = tried.get(m) || 0; if (pr.currentProgram || pr.program || n >= 2) continue; /* r128 keeps it as currentProgram */ tried.set(m, n + 1); hit = true; break; }
        });
      } catch (e) { }
      return hit;
    }
    var inPrep = false;
    st.render = function (dt, t) {
      if (inPrep) return draw.apply(st, arguments);   // the kit's own dry render inside prepare
      fr++;
      if (!st.busy && (performance.now() - t0 < 120000 || fr % 10 === 0) && need()) { runs++; DW.warmRuns = runs; inPrep = true; try { st.prepare(null).catch(function () { }); } finally { inPrep = false; } if (st.busy) return; }
      return draw.apply(st, arguments);
    };
  }
  function persist() { save.potions = hunter.potions; save.weaponLv = hunter.weaponLv; save.armorLv = hunter.armorLv; save.casterLv = hunter.casterLv; K.save.set('dw', save); }

  function ready(c) {
    showHelp(true);
    try { drawChart(); } catch (e) { }   // build the world map + first topo tile now, behind the help card, not on the first frame of play
    // sculpt the nearest species first, in the background, so herds don't stall the frame when they come into range
    try { var P0 = hunter.pos, seen = {}, order = eco.groups.slice().sort(function (a, b) { return a.pos.distanceToSquared(P0) - b.pos.distanceToSquared(P0); }).map(function (g) { return g.sp; }).filter(function (sp) { if (seen[sp.id]) return false; seen[sp.id] = 1; return true; }); DW.Creatures.prewarm(order.concat(eco.monsters ? eco.monsters.map(function (m) { return m.sp; }) : [])); } catch (e) { }
    c.hud.center('digital wilds', 'THE BLOOM', 3600);
    setTimeout(function () { c.hud.objective('FIND THE VHARKHAL', 'It roams the Amberwind Steppe. Your chart shows where it might be: read its tracks (E) and listen for roars to narrow it down.'); }, 3800);
    var tips = ['Click to look around · <kbd>WASD</kbd> move · <kbd>Shift</kbd> sprint · <kbd>Space</kbd> dodge',
      '<kbd>LMB</kbd> Cleaver combo · hold <kbd>LMB</kbd> to charge · <kbd>Q</kbd> Arc Caster',
      'Hold <kbd>RMB</kbd> for Keen Sight · <kbd>F</kbd> Skiprunner · <kbd>E</kbd> gather / carve / tracks',
      '<kbd>B</kbd> Field Guide · <kbd>M</kbd> map and fast travel · <kbd>H</kbd> or <b>?</b> how to play',
      '<kbd>J</kbd> journal · <kbd>L</kbd> expedition board · <kbd>V</kbd> photo · <kbd>G</kbd> bond · <kbd>Alt+M</kbd> multiplayer'];
    tips.forEach(function (tp, i) { setTimeout(function () { c.hud.hint(tp); }, 1200 + i * 5200); });
    setTimeout(function () { c.hud.hint(null); }, 1200 + tips.length * 5200);
  }

  /* ---------------------------------------------------------------- targets: the Vharkhal + every animal in the ecosystem */
  var T = {   // what hunter.js / the Skiprunner see as "the monster"
    alive: false, pos: new V3(),
    hitSegment: function (a, b, r, skip) {
      var h1 = mon.hitSegment(a, b, r, skip), h2 = eco.hitSegment(a, b, r, skip);
      if (h1 && h2) return a.distanceToSquared(h1.point || h1.c.wp) <= a.distanceToSquared(h2.point || h2.c.wp) ? h1 : h2;
      return h1 || h2;
    }
  };
  function lockPtOf(m) {
    if (m === mon) return mon.lockPt;
    var cs = eco.cols(m), head = null; m.lockPt = m.lockPt || new V3();
    for (var i = 0; i < cs.length; i++) if (cs[i].part === 'head') head = cs[i].wp;
    m.lockPt.copy(cs[0].wp); if (head) m.lockPt.lerp(head, 0.35);
    return m.lockPt;
  }
  function hostile(m) { return m === mon ? mon.alive && (mon.state !== 'roam' && mon.state !== 'sleep' && mon.state !== 'nest') : m.alive && !m.dormant && (m.state === 'hunt' || m.state === 'attack' || m.state === 'roar'); }
  /* true while a monster is hunting / fighting the hunter (tutorial cards and other chatter hold off) */
  function inCombat() {
    try {
      if (!hunter || !mon || !eco) return false;
      var p = hunter.pos, ms = eco.monsters || [];
      if (hostile(mon) && mon.pos.distanceTo(p) < 100) return true;
      for (var i = 0; i < ms.length; i++) { var m = ms[i]; if (m && !m.tamed && m.pos && hostile(m) && m.pos.distanceTo(p) < 80) return true; }
      return !!(lockT && lockT.alive);
    } catch (e) { return false; }
  }
  DW.inCombat = inCombat;
  function pickLock(camera) {
    var p = hunter.pos, best = null, bs = 1e9, fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
    function consider(m, pt, reach) {
      var dx = pt.x - p.x, dz = pt.z - p.z, d = Math.hypot(dx, dz); if (d > reach) return;
      var dot = (dx * fx + dz * fz) / (d || 1), s = d * (2 - dot) + (m === lockT ? -20 : 0);
      if (s < bs) { bs = s; best = m; }
    }
    if (mon.alive) consider(mon, mon.lockPt, 60);
    eco.monsters.forEach(function (m) { if (m.alive && !m.tamed && !m.dormant && !m.under) consider(m, lockPtOf(m), 50 + m.radius * 3); });
    return best;
  }

  /* ---------------------------------------------------------------- combat feedback */
  var ELC = { none: 0xffb060, fire: 0xff6a20, frost: 0x9ad8ff, shock: 0xc8a0ff, venom: 0x9aff6a };
  function onHit(hit, dmg, kind) {
    var el = save.element || 'none', r;
    if (hit.mon) r = eco.damage(hit.mon, hit, dmg, kind, el);
    else { if (el !== 'none' && el === DW.SP.vharkhal.weak) dmg *= 1.3; r = mon.damage(hit, dmg, kind); }
    if (!r) return;
    var heavy = kind === 'charged2' || kind === 'charged3' || kind === 'focus' || kind === 'leap' || r.crit;
    hitstop = kind === 'bolt' ? 0 : heavy ? 0.11 : 0.06;
    ctx.shake = Math.max(ctx.shake, kind === 'bolt' ? 0.04 : heavy ? 0.45 : 0.18);
    var p = hit.point || hit.c.wp;
    DW.fx.burst(p, heavy ? 26 : 12, heavy ? 10 : 6, r.crit ? 0xff5a2a : 0xffb060, 0.5, heavy ? 0.22 : 0.15, 9);
    if (el !== 'none') DW.fx.burst(p, 10, 5, ELC[el], 0.6, 0.18, 4);
    for (var i = 0; i < (heavy ? 10 : 4); i++) DW.fx.spawn(p.x, p.y, p.z, (Math.random() - 0.5) * 8, Math.random() * 6, (Math.random() - 0.5) * 8, 0x7df9ff, 0.5, 0.09, 10, 1);
    K.audio.noise(heavy ? 0.3 : 0.16, { vol: heavy ? 0.24 : 0.14, freq: 1400, slide: 260 }); K.audio.tone(heavy ? 90 : 140, 0.22, { type: 'square', vol: heavy ? 0.1 : 0.06, slide: 45 });
    if (r.crit) K.audio.tone(1760, 0.3, { type: 'triangle', vol: 0.07, slide: 2400 });
    ctx.hud.hitmarker(heavy);
    number(p, r.dmg, r.crit ? 'crit' : kind === 'bolt' ? 'small' : '');
  }
  var nums = [];
  function number(p, v, cls) {
    if (nums.length > 40) return;
    var el = document.createElement('i'); el.className = cls || ''; el.textContent = v; ui.nums.appendChild(el);
    nums.push({ el: el, p: p.clone().add(tmp.set((Math.random() - 0.5) * 0.8, 0.4, (Math.random() - 0.5) * 0.8)), t: 0 });
  }

  /* ---------------------------------------------------------------- status effects (elemental hits, lava) */
  var STATUS = { burn: { name: 'BURNING', t: 5, col: '#ff7a30', tip: 'dodge roll to put it out' }, venom: { name: 'POISONED', t: 10, col: '#9aff6a', tip: 'drink a potion' }, frost: { name: 'FROSTBITE', t: 6, col: '#9ad8ff', tip: 'stamina drains' }, shock: { name: 'SHOCKED', t: 4, col: '#c8a0ff', tip: 'stamina jolts' } };
  function addStatus(el, k) { var key = el === 'fire' ? 'burn' : el; if (!STATUS[key]) return; var was = statusFx[key] > 0; statusFx[key] = Math.max(statusFx[key], STATUS[key].t * (k || 1)); if (!was) ctx.hud.toast('<b style="color:' + STATUS[key].col + '">' + STATUS[key].name + '</b> · ' + STATUS[key].tip); }
  function tickStatus(dt) {
    if (hunter.state === 'dead') { Object.keys(statusFx).forEach(function (k) { statusFx[k] = 0; }); return; }
    if (statusFx.burn > 0) { statusFx.burn -= dt * (hunter.state === 'dodge' ? 4 : 1) * (hunter.wading ? 6 : 1); hunter.hp = Math.max(1, hunter.hp - 3 * dt); if (Math.random() < dt * 14) DW.fx.spawn(hunter.pos.x + (Math.random() - 0.5) * 0.6, hunter.pos.y + 0.4 + Math.random(), hunter.pos.z + (Math.random() - 0.5) * 0.6, 0, 1.6, 0, 0xff7a30, 0.5, 0.15, -1, 1); }
    if (statusFx.venom > 0) { statusFx.venom -= dt * (hunter.state === 'potion' ? 20 : 1); hunter.hp = Math.max(1, hunter.hp - 1.6 * dt); }
    if (statusFx.frost > 0) { statusFx.frost -= dt; hunter.st = Math.max(0, hunter.st - dt * 0.1); }
    if (statusFx.shock > 0) { statusFx.shock -= dt; if (Math.random() < dt * 1.5) { hunter.st = Math.max(0, hunter.st - 0.15); DW.fx.burst(tmp.set(hunter.pos.x, hunter.pos.y + 1.2, hunter.pos.z), 6, 4, 0xc8a0ff, 0.25, 0.08, 0); } }
    // lava: the glow burns
    if (!hunter.riding && hunter.grounded !== false && DW.lava(hunter.pos.x, hunter.pos.z) > 0.3) { lavaT += dt; hunter.hp = Math.max(1, hunter.hp - 14 * dt); if (lavaT > 0.3) { addStatus('burn', 1); } } else lavaT = 0;
  }

  /* ---------------------------------------------------------------- events from monsters */
  function nm(a) { return a.sp ? a.sp.name : 'Vharkhal'; }
  function rankLabel(sp) { return (sp.apex ? 'apex · ' : '') + 'rank ' + (sp.rank || 2) + ' · ' + DW.ELEMENTS[sp.element || 'none'].name.toLowerCase(); }
  function monsterEvent(n, a, d, isV) {
    var h = ctx.hud, sp = isV ? DW.SP.vharkhal : a.sp, dist = (isV ? mon.pos : a.pos).distanceTo(hunter.pos);
    if (!isV && !a.mon) {   // small game
      if (n === 'dead' && d && d.by === 'player') guide.study(sp, 1);
      if (n === 'kill' && dist < 120) guide.study(a.sp, 0);
      return;
    }
    if (n === 'spotted' && isV) { VH.seen = mon.pos.clone(); VH.seenT = ctx.time; }
    if (n === 'spotted') { guide.see(sp, true); h.center(rankLabel(sp), sp.name.toUpperCase(), 3400); if (!save.contract) h.objective('THE HUNT', 'Slay the ' + sp.name + '. Break its parts for rare materials.'); }
    if (n === 'enrage' && dist < 160) h.toast('<b>The ' + nm(a) + ' is enraged</b>' + (a.inTempest ? ' and drinking the storm' : ''), 'warn');
    if (n === 'calm' && dist < 160) h.toast('The ' + nm(a) + ' has calmed down');
    if (n === 'flee') { h.toast('<b>The ' + nm(a) + ' is limping away</b>. Follow its glowing tracks'); h.objective('THE HUNT', 'The ' + nm(a) + ' is fleeing to rest. Follow it.'); }
    if (n === 'sleep' && dist < 260) { h.toast('The ' + nm(a) + ' is asleep. Your first hit deals <b>double damage</b>'); }
    if (n === 'sleepHit') h.toast('<b>SLEEPING BONUS ×2</b>');
    if (n === 'wound' && !tutWound) { tutWound = true; h.hint('A <b>wound</b> opened. Hold <kbd>RMB</kbd> for Keen Sight, then <kbd>LMB</kbd> for a Rend Strike'); setTimeout(function () { h.hint(null); }, 6000); }
    if (n === 'popped') h.toast('Wound torn open: <b>×3 damage</b>');
    if (n === 'topple') h.toast('<b>Toppled!</b> Go all in');
    if (n === 'break') {
      var mat;
      if (isV) mat = d.part === 'head' ? 'crest' : d.part === 'tail' ? null : 'membrane';
      else mat = d.part === 'tail' ? null : sp.element !== 'none' && Math.random() < 0.6 ? sp.element : 'mhide';
      h.toast('Broke the <b>' + d.label + '</b>!' + (mat ? ' +1 ' + MATS[mat] : ' Carve the tail (E)'), 'good');
      if (mat) save.mats[mat]++;
      K.oc.earn(10, 'Broke a ' + sp.name + ' ' + d.label, 'break-' + (isV ? '' : sp.id + '-') + d.part + '-' + save.hunts);
    }
    if (n === 'kill' && dist < 160) h.toast('The <b>' + nm(a) + '</b> brought down a ' + d.sp.name);
    if (n === 'clash' && dist < 240) { h.center('turf war', nm(a).toUpperCase() + ' vs ' + nm(d).toUpperCase(), 3000); guide.see(a.sp, true); guide.see(d.sp, true); K.oc.earn(15, 'Witnessed a turf war', 'turf-first'); }
    if (n === 'clashEnd' && dist < 240) h.toast('The <b>' + nm(a) + '</b> drove off the ' + nm(d));
    if (n === 'lost') h.toast('The ' + nm(a) + ' lost your trail');
    if (n === 'apex') h.toast('<b>An apex ' + sp.name + '</b> has woken in ' + DW.BIOMES[sp.biomes[0]].name, 'warn');
    if (n === 'dead' && (isV || (d && d.by === 'player'))) {
      h.center('hunt complete', sp.name.toUpperCase() + ' SLAIN', 4200); K.audio.success();
      K.oc.earn(isV ? 60 : 30 + (sp.rank || 2) * 10, 'Hunted a ' + sp.name, 'hunt-' + save.hunts);
      if (!save.hunted[sp.id]) { save.hunted[sp.id] = 0; if (!isV) K.oc.earn(40, 'First ' + sp.name + ' hunt', 'first-' + sp.id); }
      save.hunted[sp.id]++;
      if (isV && mon.inTempest) { save.mats.gland++; setTimeout(function () { h.toast('Slain in a TEMPEST: <b>+1 Storm Gland</b>', 'good'); }, 1500); }
      guide.hunt(sp);
      if (save.contract && save.contract.id === sp.id) {
        var cn = save.contractsDone++; save.contract = null;
        K.oc.earn(25 + (sp.rank || 2) * 5, 'Contract: ' + sp.name, 'contract-' + cn); save.mats.mhide += 2;
        setTimeout(function () { h.toast('<b>Contract complete</b> · +2 Monster Hide', 'good'); }, 2000);
      }
      save.hunts++; persist();
      h.objective('CARVE', 'Carve the ' + sp.name + ' (E), then forge new gear at any camp.');
      if (isV) { respawnT = 150; VH.bearings.length = 0; }
      if (lockT === a || isV && lockT === mon) lockT = null;
    }
  }

  /* ---------------------------------------------------------------- camps: forge, rest, hunt board, discovery */
  var FORGE = [
    { key: 'weaponLv', name: 'Cleaver', max: 10, cost: function (L) { return L <= 6 ? { plate: 3 * (L - 1), crest: L >= 3 ? 1 : 0, gland: L >= 5 ? 1 : 0 } : { mhide: 2 * (L - 6), fang: 3, bone: 2, apex: L >= 9 ? 1 : 0 }; }, gain: '+16% Cleaver damage' },
    { key: 'casterLv', name: 'Arc Caster', max: 10, cost: function (L) { return L <= 6 ? { plate: 2 * (L - 1), membrane: L >= 3 ? 1 : 0 } : { mhide: 2 * (L - 6), feather: 3, scale: 2, apex: L >= 9 ? 1 : 0 }; }, gain: '+18% bolt damage, +2 bolts' },
    { key: 'armorLv', name: 'Plated armour', max: 10, cost: function (L) { return L <= 6 ? { plate: 3 * (L - 1), spur: L >= 3 ? 1 : 0 } : { mhide: 2 * (L - 6), hide: 4, shell: 2, apex: L >= 9 ? 1 : 0 }; }, gain: '+20 health, less damage taken' }
  ];
  function costText(c) { return Object.keys(c).filter(function (k) { return c[k] > 0; }).map(function (k) { return c[k] + ' ' + MATS[k]; }).join(', '); }
  function affordable(c) { return Object.keys(c).every(function (k) { return (save.mats[k] || 0) >= c[k]; }); }
  function sparks(p) { for (var i = 0; i < 30; i++) DW.fx.spawn(p.x, p.y + 1.5, p.z, (Math.random() - 0.5) * 5, Math.random() * 5, (Math.random() - 0.5) * 5, 0xffa040, 0.7, 0.12, 9, 1); }
  function openForge(camp) {
    var h = ctx.hud; ctx.setUI(true);
    var m = save.mats, opts = [], acts = [];
    FORGE.forEach(function (f) {
      var L = hunter[f.key] + 1;
      if (hunter[f.key] >= f.max) { opts.push({ label: f.name + ' is fully forged (Lv ' + hunter[f.key] + ')' }); acts.push(null); return; }
      var c = f.cost(L); opts.push({ label: 'Forge ' + f.name + ' Lv ' + L + ' · ' + costText(c) + (affordable(c) ? '' : ' (need more)') });
      acts.push(function () { if (!affordable(c)) { h.toast('Not enough materials. Hunt, carve and break parts.'); return; } Object.keys(c).forEach(function (k) { m[k] -= c[k]; }); hunter[f.key] = L; hunter.setLevels(hunter.weaponLv, hunter.armorLv, hunter.casterLv); persist(); h.toast('<b>' + f.name + ' Lv ' + L + '</b> · ' + f.gain, 'good'); K.audio.success(); sparks(camp.bench); });
    });
    opts.push({ label: 'Infuse weapons with an element (now: ' + DW.ELEMENTS[save.element].name + ')' }); acts.push(function () { openInfuse(camp); });
    opts.push({ label: 'Leave' }); acts.push(null);
    var have = Object.keys(MATS).filter(function (k) { return m[k] > 0; }).map(function (k) { return MATS[k] + ' ' + m[k]; }).join(' · ') || 'no materials yet';
    h.choices('CAMP FORGE', have + '  |  Hunts: ' + save.hunts, opts, function (i) { ctx.setUI(false); if (i >= 0 && acts[i]) acts[i](); });
  }
  function openInfuse(camp) {
    var h = ctx.hud; ctx.setUI(true);
    var els = ['fire', 'frost', 'shock', 'venom'], opts = [], acts = [];
    els.forEach(function (el) {
      var c = {}; c[el] = 2; c.mhide = 1;
      if (save.element === el) { opts.push({ label: DW.ELEMENTS[el].name + ' (current)' }); acts.push(null); return; }
      opts.push({ label: DW.ELEMENTS[el].name + ' · ' + costText(c) + (affordable(c) ? '' : ' (need more)') });
      acts.push(function () { if (!affordable(c)) { h.toast('Carve ' + MATS[el] + 's from ' + DW.ELEMENTS[el].name.toLowerCase() + ' monsters'); return; } Object.keys(c).forEach(function (k) { save.mats[k] -= c[k]; }); save.element = el; hunter.setGlow(GLOWC[el]); persist(); h.toast('Weapons infused with <b style="color:' + DW.ELEMENTS[el].color + '">' + DW.ELEMENTS[el].name + '</b>. Hit monsters weak to it for ×1.35', 'good'); K.audio.success(); sparks(camp.bench); });
    });
    opts.push({ label: 'Strip the element (neutral)' }); acts.push(function () { save.element = 'none'; hunter.setGlow(GLOWC.none); persist(); h.toast('Weapons are neutral again'); });
    opts.push({ label: 'Back' }); acts.push(null);
    h.choices('ELEMENT INFUSION', 'Monsters take ×1.35 from their weakness and ×0.75 from their own element. Your Field Guide shows weaknesses once you have studied a species.', opts, function (i) { ctx.setUI(false); if (i >= 0 && acts[i]) acts[i](); });
  }
  function openRest() {
    var h = ctx.hud; ctx.setUI(true);
    h.choices('CAMPFIRE', 'It is ' + DW.time.label() + '. Resting heals you, cures ailments and refills potions to 5.', [{ label: 'Rest a while' }, { label: 'Rest until dawn (06:00)' }, { label: 'Rest until dusk (18:30)' }, { label: 'Rest until night (22:00)' }, { label: 'Leave' }], function (i) {
      ctx.setUI(false); if (i < 0 || i > 3) return;
      var to = [null, 6, 18.5, 22][i];
      if (to != null) { h.fade(1); setTimeout(function () { DW.time.h = to; h.fade(0); h.toast('You rest until ' + DW.time.label()); }, 700); }
      rest();
    });
  }
  function rest() { hunter.hp = hunter.maxHp; hunter.st = 1; hunter.potions = Math.max(hunter.potions, 5); Object.keys(statusFx).forEach(function (k) { statusFx[k] = 0; }); persist(); ctx.hud.toast('Rested. Health full, potions refilled'); K.audio.tone(392, 0.6, { type: 'sine', vol: 0.06 }); K.audio.tone(523, 0.8, { type: 'sine', vol: 0.06, delay: 0.2 }); }
  function openBoard(camp) {
    var h = ctx.hud; ctx.setUI(true);
    var list = eco.monsters.filter(function (m) { return m.sp.biomes[0] === camp.biome && !m.dormant && m.alive; }).map(function (m) { return m.sp; });
    if (camp.biome === 0 && mon.alive) list.unshift(DW.SP.vharkhal);
    var opts = [], acts = [];
    if (save.contract) { var cs = DW.SP[save.contract.id]; opts.push({ label: 'Abandon contract: ' + (cs ? cs.name : '?') }); acts.push(function () { save.contract = null; persist(); h.toast('Contract abandoned'); }); }
    list.slice(0, 5).forEach(function (sp) {
      var known = guide.level(sp) >= 1;
      opts.push({ label: 'Hunt ' + (known ? sp.name : 'an unknown monster') + ' · rank ' + (sp.rank || 2) + (sp.apex ? ' (APEX)' : '') + ' · reward ' + (25 + (sp.rank || 2) * 5) + ' OC + 2 Monster Hide' });
      acts.push(function () { save.contract = { id: sp.id, camp: camp.id }; persist(); guide.see(sp, false); h.objective('CONTRACT', 'Hunt the ' + sp.name + ' in ' + DW.BIOMES[sp.biomes[0]].name + '. Its territory is marked on the compass and map.'); h.toast('Contract taken: <b>' + sp.name + '</b>', 'good'); });
    });
    if (!list.length) { opts.push({ label: 'No contracts here right now. Come back later.' }); acts.push(null); }
    opts.push({ label: 'Leave' }); acts.push(null);
    h.choices(camp.name.toUpperCase() + ' · HUNT BOARD', 'Contracts pay extra and mark the target\'s territory. Contracts done: ' + save.contractsDone, opts, function (i) { ctx.setUI(false); if (i >= 0 && acts[i]) acts[i](); });
  }
  function travel(camp) {
    if (!save.camps[camp.id]) return false;
    if (hostileNear()) { ctx.hud.toast('Can\'t fast travel while a monster is hunting you'); return false; }
    ctx.hud.fade(1);
    setTimeout(function () {
      if (hunter.riding) hunter.dismount(false); hunter.revive(camp.x + 2, camp.z - 6);
      bird.pos.set(camp.x + 6, DW.height(camp.x + 6, camp.z - 4), camp.z - 4); bird.vel.set(0, 0, 0); bird.state = 'idle';
      land.prime(hunter.pos); ctx.hud.fade(0); ctx.hud.toast('Arrived at <b>' + camp.name + '</b>');
    }, 700);
    return true;
  }
  function hostileNear() { if (hostile(mon) && mon.pos.distanceTo(hunter.pos) < 120) return true; for (var i = 0; i < eco.monsters.length; i++) { var m = eco.monsters[i]; if (hostile(m) && m.pos.distanceTo(hunter.pos) < 120) return true; } return false; }
  function nearestCamp(p, discoveredOnly) { var best = null, bd = 1e9; DW.camps.forEach(function (c) { if (discoveredOnly && !save.camps[c.id]) return; var d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = c; } }); return best; }

  /* ---------------------------------------------------------------- carving */
  function addGot(got) { Object.keys(got).forEach(function (k) { save.mats[k] = (save.mats[k] || 0) + got[k]; }); setTimeout(function () { ctx.hud.toast('Carved: ' + Object.keys(got).map(function (k) { return '<b>' + got[k] + ' ' + MATS[k] + '</b>'; }).join(', ')); }, 600); persist(); }
  function carveStart() { hunter.state = 'carve'; hunter.st0 = 0; K.audio.noise(0.5, { vol: 0.1, type: 'bandpass', freq: 1200, slide: 600 }); }
  function carveV(fromTail) {
    carveStart(); var got = {};
    if (fromTail) { mon.cutTail.userData.carves--; got.spur = 1; }
    else { mon.carves++; got.plate = 1 + (Math.random() < 0.5 ? 1 : 0); if (Math.random() < (mon.parts.head.broken ? 0.3 : 0.12)) got.crest = 1; if (Math.random() < 0.2) got.membrane = 1; if (mon.inTempest && Math.random() < 0.3) got.gland = 1; }
    addGot(got);
  }
  function carveE(k) {
    carveStart(); k.carves--; var sp = k.sp, got = {};
    if (k.mon) {
      if (k.tail) { got.mhide = 1; got.bone = 1; }
      else { got.mhide = 1 + (Math.random() < 0.5 ? 1 : 0); if (Math.random() < 0.5) got.bone = 1; if (sp.element !== 'none' && Math.random() < (k.mon.brk ? 0.6 : 0.35)) got[sp.element] = 1; if (sp.apex && Math.random() < 0.45) got.apex = 1; }
      save.trophies[sp.id] = (save.trophies[sp.id] || 0) + 1; guide.study(sp, 1);
    } else {
      var d = (sp.drops || []).filter(function (x) { return MATS[x]; }); if (!d.length) d = ['hide'];
      var m1 = d[(Math.random() * d.length) | 0]; got[m1] = 1; if (Math.random() < 0.35) got[d[0]] = (got[d[0]] || 0) + 1;
      guide.study(sp, 1);
    }
    addGot(got);
  }

  /* ---------------------------------------------------------------- frame */
  function update(dt, t, c) {
    if (!c.stage._dwWarm) warmWatch(c);   // first update = first frame after the kit's warm-up
    var inp = c.input, camera = c.camera, p00 = performance.now();
    perfFrame(c);
    var dtG = hitstop > 0 ? dt * 0.08 : dt; hitstop = Math.max(0, hitstop - dt);
    if (!c.uiMode) { var lk = inp.look(dt); cam.yaw -= lk.x; cam.pitch = U.clamp(cam.pitch + lk.y, -0.5, 1.25); }
    focusOn = (inp.mouse.down[2] || inp.pad.lt > 0.5) && !c.uiMode && hunter.state !== 'dead';
    // Keen Sight: lock on to the best monster in front of you, lean the camera toward its wounds
    var lockYaw = null, wound = null;
    if (focusOn) { if (!lockT || !(lockT === mon ? mon.alive : lockT.alive)) lockT = pickLock(camera); } else lockT = null;
    if (lockT) {
      var lp = lockPtOf(lockT), wr = lockT === mon ? 14 : 10 + lockT.scale * 1.5;
      var tw = lockT === mon ? mon.nearestWound(tmp3.set(hunter.pos.x, hunter.pos.y + 2, hunter.pos.z), wr) : eco.nearestWound(lockT, tmp3.set(hunter.pos.x, hunter.pos.y + 2, hunter.pos.z), wr);
      var tgt = tw ? tw.pos : lp;
      if (hunter.pos.distanceTo(lp) < 70 + (lockT.radius || 0) * 3) {
        // frame both: aim at a point between the hunter and the target, nearer the target the further away it is
        var gp = Math.hypot(tgt.x - hunter.pos.x, tgt.z - hunter.pos.z), wA = U.clamp(0.62 + gp / 60, 0.62, 0.95);
        var ax = hunter.pos.x + (tgt.x - hunter.pos.x) * wA, az = hunter.pos.z + (tgt.z - hunter.pos.z) * wA, ay = hunter.pos.y + 1.5 + (tgt.y - hunter.pos.y - 1.5) * wA;
        var dx = ax - camera.position.x, dz = az - camera.position.z, want = Math.atan2(-dx, -dz);
        cam.yaw = K.dampAngle(cam.yaw, want, 3.5, dt);
        var dh = Math.hypot(dx, dz), wp = U.clamp(Math.atan2(camera.position.y - ay, dh), -0.3, 0.9); cam.pitch = K.damp(cam.pitch, wp, 2.5, dt);
        lockYaw = Math.atan2(tgt.x - hunter.pos.x, tgt.z - hunter.pos.z);
      } else lockT = null;
      if (lockT && hunter.weapon === 'cleaver') { var reach = lockT === mon ? 7.5 : 6 + lockT.scale; tmp.set(hunter.pos.x, hunter.pos.y + 1.8, hunter.pos.z); wound = lockT === mon ? mon.nearestWound(tmp, reach) : eco.nearestWound(lockT, tmp, reach); }
    }
    lockWound = wound;
    // the threat the Skiprunner shies away from
    T.alive = false; var bd = 1e9;
    if (mon.alive) { T.alive = true; T.pos.copy(mon.pos); bd = mon.pos.distanceTo(bird.pos); }
    for (var i = 0; i < eco.monsters.length; i++) { var m = eco.monsters[i]; if (!m.alive || m.dormant) continue; var d = m.pos.distanceTo(bird.pos) - m.radius; if (d < bd) { bd = d; T.alive = true; T.pos.copy(m.pos); } }
    computeAim(camera);
    var io = { input: inp, camYaw: cam.yaw, camPitch: cam.pitch, aimPoint: aimPoint, focus: focusOn, monster: T, wound: wound, lockYaw: lockYaw, t: t, hunter: hunter, tempest: DW.weather.tempest, camera: camera,
      shake: function (v) { c.shake = Math.max(c.shake, v * (hunter.pos.distanceTo(mon.pos) < 40 ? 1 : 0.3)); } };
    interact(inp, c);
    if (hunter.state === 'dead') { deadT += dt; if (deadT > 2.6) faint(); } else deadT = 0;
    var p0 = prof('input', p00);
    land.update(dt, t, hunter.pos, camera, mon.pos);
    DW.tickWarns(dt); fireTick(camera);
    p0 = prof('land', p0);
    hunter.update(dtG, io);
    bird.update(dtG, io);
    p0 = prof('hunter', p0);
    mon.update(dtG, io);
    p0 = prof('vharkhal', p0);
    io.shake = function (v) { c.shake = Math.max(c.shake, v); };
    DW.shadowFocus = hunter.pos;
    eco.update(dtG, io);
    p0 = prof('eco', p0);
    tickStatus(dt);
    if (respawnT > 0) { respawnT -= dt; if (respawnT <= 0) { var a = Math.random() * 6.28; mon.reset(DW.NEST.x - 60 + Math.cos(a) * 40, DW.NEST.z + 70 + Math.sin(a) * 40); ctx.hud.toast('<b>Another Vharkhal</b> has claimed the steppe. Check your chart'); vhReset(380); } }
    discovery(dt, camera);
    vhUpdate(dt, t);
    guide.update(dt);
    p0 = prof('guide', p0);
    updateCamera(dt, c);
    p0 = prof('camera', p0);
    hud(dt, t, c);
    prof('hud', p0); prof('update', p00);
  }
  function discovery(dt, camera) {
    scanT -= dt; if (scanT > 0) return; scanT = 0.4;
    var p = hunter.pos;
    // biomes
    var bi = DW.biomeAt(p.x, p.z);
    if (bi !== curBiome) {
      var B = DW.BIOMES[bi]; curBiome = bi;
      if (!save.biomes[B.id]) { save.biomes[B.id] = 1; ctx.hud.center('new land', B.name.toUpperCase(), 3400); setTimeout(function () { ctx.hud.toast(U.esc(B.blurb)); }, 1600); K.oc.earn(10, 'Discovered ' + B.name, 'biome-' + B.id); persist(); }
      else ctx.hud.toast('Entering <b>' + U.esc(B.name) + '</b>');
    }
    // camps
    DW.camps.forEach(function (cp) { if (!save.camps[cp.id] && Math.hypot(cp.x - p.x, cp.z - p.z) < 30) { save.camps[cp.id] = 1; ctx.hud.toast('<b>' + cp.name + '</b> discovered. Fast travel from the map (M)', 'good'); K.oc.earn(15, 'Found ' + cp.name, 'camp-' + cp.id); persist(); } });
    // sightings: anything near enough and in view joins the Field Guide
    var fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
    eco.speciesNear(p, 70).forEach(function (o) {
      var a = o.a; if (!a.alive && a.state !== 'dead') return;
      var dx = a.pos.x - p.x, dz = a.pos.z - p.z, dot = (dx * fx + dz * fz) / (o.d || 1);
      if (o.d < 18 || dot > 0.55) guide.see(a.sp, false);
    });
    if (mon.alive && mon.pos.distanceTo(p) < 80) guide.see(DW.SP.vharkhal, false);
  }
  function computeAim(camera) {
    var o = camera.position, d = tmp.set(0, 0, -1).applyQuaternion(camera.quaternion);
    var best = 220;
    function ray(cc) { if (!cc.on) return; var ox = o.x - cc.wp.x, oy = o.y - cc.wp.y, oz = o.z - cc.wp.z, b = ox * d.x + oy * d.y + oz * d.z, cq = ox * ox + oy * oy + oz * oz - cc.r * cc.r, h = b * b - cq; if (h < 0) return; var tt = -b - Math.sqrt(h); if (tt > 0 && tt < best) best = tt; }
    if (mon.alive) mon.cols.forEach(ray);
    for (var i = 0; i < eco.animals.length; i++) {
      var a = eco.animals[i]; if (!a.alive || a.under) continue;
      var ax = a.pos.x - o.x, az = a.pos.z - o.z, along = ax * d.x + az * d.z; if (along < 0 || along > best) continue;
      var side = Math.abs(ax * d.z - az * d.x); if (side > a.radius * 3 + 2) continue;
      eco.cols(a).forEach(ray);
    }
    for (var s = 2; s < best; s += 2) { if (o.y + d.y * s < DW.height(o.x + d.x * s, o.z + d.z * s)) { best = s; break; } }
    aimPoint.copy(o).addScaledVector(d, best);
  }
  function interact(inp, c) {
    if (c.uiMode || hunter.state === 'dead') { c.hud.prompt(null); return; }
    if (inp.hit('KeyB')) { guide.openBook(); return; }
    if (inp.hit('KeyM')) { guide.openMap(); return; }
    if (inp.hit('KeyH')) { showHelp(); return; }
    var p = hunter.pos, prompt = null, act = null;
    if (inp.hit('KeyF')) { if (hunter.riding) hunter.dismount(false); else if (bird.near()) bird.mount(); else if (hunter.state === 'move') bird.whistle(); }
    if (!hunter.riding && hunter.state === 'move') {
      var herb = DW.nearHerb(p), carc = eco.carvableNear(p), trk = eco.nearTrack(p, 2.6), camp = DW.nearCamp(p.x, p.z, 16);
      if (mon.carvable(p)) { prompt = '<kbd>E</kbd> Carve the Vharkhal (' + (mon.maxCarves - mon.carves) + ' left)'; act = function () { carveV(false); }; }
      else if (mon.tailCarvable(p)) { prompt = '<kbd>E</kbd> Carve the severed tail'; act = function () { carveV(true); }; }
      else if (carc) { prompt = '<kbd>E</kbd> Carve the ' + (carc.tail ? carc.sp.name + '\'s tail' : carc.sp.name) + ' (' + carc.carves + ' left)'; act = function () { carveE(carc); }; }
      else if (trk && trk.kind === 'vharkhal') { prompt = '<kbd>E</kbd> Read the claw-drag tracks'; act = function () { vhStudy(trk); }; }
      else if (trk) { prompt = '<kbd>E</kbd> Study the tracks' + (guide.level(trk.sp) >= 1 ? ' (' + trk.sp.name + ')' : ''); act = function () { eco.takeTrack(trk); guide.study(trk.sp, 1); guide.see(trk.sp, false); hunter.state = 'gather'; hunter.st0 = 0; K.audio.tone(660, 0.15, { type: 'triangle', vol: 0.06 }); K.audio.tone(990, 0.2, { type: 'triangle', vol: 0.05, delay: 0.1 }); c.hud.toast('Tracks studied: <b>' + trk.sp.name + '</b>. It is marked on your compass for a while'); }; }
      else if (herb) { prompt = '<kbd>E</kbd> Gather Glowmoss (potion ' + hunter.potions + '/' + hunter.maxPotions + ')'; act = function () { if (hunter.potions >= hunter.maxPotions) { c.hud.toast('Potion pouch is full'); return; } DW.takeHerb(herb); hunter.potions++; hunter.state = 'gather'; hunter.st0 = 0; K.audio.tone(880, 0.12, { type: 'triangle', vol: 0.06 }); K.audio.tone(1320, 0.16, { type: 'triangle', vol: 0.05, delay: 0.08 }); for (var i = 0; i < 12; i++) DW.fx.spawn(herb.x, herb.y + 0.6, herb.z, (Math.random() - 0.5) * 2, 1 + Math.random() * 2, (Math.random() - 0.5) * 2, 0x7dffd0, 0.8, 0.12, 2, 1); c.hud.toast('+1 potion (Glowmoss)'); }; }
      else if (camp && p.distanceTo(camp.bench) < 3.2) { prompt = '<kbd>E</kbd> Camp forge'; act = function () { openForge(camp); }; }
      else if (camp && p.distanceTo(camp.fire) < 3.6) { prompt = '<kbd>E</kbd> Rest by the fire'; act = openRest; }
      else if (camp && Math.hypot(p.x - camp.board.x, p.z - camp.board.z) < 3) { prompt = '<kbd>E</kbd> Hunt board'; act = function () { openBoard(camp); }; }
      else if (bird.near()) prompt = '<kbd>F</kbd> Ride the Skiprunner';
    }
    c.hud.prompt(prompt);
    if (act && inp.hit('KeyE')) act();
  }
  function faint() {
    deadT = -99; faints++; ctx.hud.fade(1);
    var camp = nearestCamp(hunter.pos, true) || DW.camps[0];
    setTimeout(function () {
      hunter.revive(camp.x + 2, camp.z - 6); hunter.potions = Math.max(hunter.potions, 3); bird.pos.set(camp.x + 6, DW.height(camp.x + 6, camp.z - 4), camp.z - 4); bird.state = 'idle';
      land.prime(hunter.pos); ctx.hud.fade(0); deadT = 0; lockT = null;
      if (faints >= 3) { faints = 0; ctx.hud.center('hunt failed', 'BACK TO CAMP', 3000); ctx.hud.objective('THE WILDS', 'Regroup, forge better gear, and try again.'); }
      else ctx.hud.toast('You were knocked out and carried back to ' + camp.name + ' (' + faints + '/3)');
    }, 900);
  }

  /* ---------------------------------------------------------------- camera */
  /* third-person camera: a spring-damped pivot that trails the hunter, terrain collision that pulls in fast and eases
     back out slowly, lock-on framing that backs off to keep a big monster and the hunter in shot, and smooth
     (noise-based, not random-per-frame) shake that scales with hit strength. */
  var camPos = new V3(), camSm = { ok: false, pos: new V3(), col: 99, shT: 0 };
  function updateCamera(dt, c) {
    var camera = c.camera, riding = hunter.riding, aiming = focusOn;
    var big = lockT && lockT !== mon ? Math.min(2.2, 1 + (lockT.scale - 2.5) * 0.25) : 1;
    var base = riding ? 7.4 : aiming ? (hunter.weapon === 'caster' ? 2.6 : 4.4 * Math.max(1, big)) : 5.6;
    var frameW = 0;
    if (lockT && hunter.weapon !== 'caster') { var lp = lockPtOf(lockT), gap = Math.hypot(lp.x - hunter.pos.x, lp.z - hunter.pos.z), rad = lockT === mon ? 6 : (lockT.radius || 2); frameW = U.clamp(rad * 0.35 + gap * 0.1 - 1, 0, 7); }
    cam.frame = K.damp(cam.frame || 0, frameW, 2.5, dt);
    // sprinting / galloping pulls the camera back a little (speed reads better), an idle hunter lets it settle in
    var vv = riding ? bird.vel : hunter.vel, spd = vv ? Math.hypot(vv.x, vv.z) : 0;
    cam.run = K.damp(cam.run || 0, hunter.sprinting ? 0.7 : riding ? U.clamp(spd * 0.04, 0, 1.2) : 0, 2.2, dt);
    cam.dist = K.damp(cam.dist, base * cam.zoom + cam.frame + (aiming ? 0 : cam.run), 5, dt);
    cam.shoulder = K.damp(cam.shoulder, aiming ? (hunter.weapon === 'caster' ? 0.75 : 0.55) : 0.0, 8, dt);
    var h = riding ? 1.95 : hunter.state === 'dodge' ? 1.2 : 1.55;
    // look-ahead: the pivot leads the hunter by a fraction of a second of travel, so the view opens up where you are
    // heading instead of trailing behind (off while locked on, aiming or dodging: framing wins there)
    var lead = lockT || aiming || hunter.state === 'dodge' || !vv ? 0 : riding ? 0.22 : 0.14;
    cam.lx = K.damp(cam.lx || 0, vv ? U.clamp(vv.x * lead, -2.5, 2.5) : 0, 3, dt); cam.lz = K.damp(cam.lz || 0, vv ? U.clamp(vv.z * lead, -2.5, 2.5) : 0, 3, dt);
    tmp2.set(hunter.pos.x + cam.lx, hunter.pos.y + h + cam.frame * 0.14, hunter.pos.z + cam.lz);
    if (!camSm.ok || camSm.pos.distanceToSquared(tmp2) > 400) { camSm.pos.copy(tmp2); camSm.ok = true; camSm.col = 99; }
    var kH = 1 - Math.exp(-dt * (riding ? 10 : 16)), kV = 1 - Math.exp(-dt * (hunter.state === 'dodge' ? 5 : 8));
    camSm.pos.x += (tmp2.x - camSm.pos.x) * kH; camSm.pos.z += (tmp2.z - camSm.pos.z) * kH; camSm.pos.y += (tmp2.y - camSm.pos.y) * kV;
    camTarget.copy(camSm.pos);
    var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    var rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
    var back = tmp.set(Math.sin(cam.yaw) * cp, sp, Math.cos(cam.yaw) * cp);
    var want = cam.dist, hit = want;
    for (var s = 0.6; s <= want; s += 0.35) { var px = camTarget.x + back.x * s + rx * cam.shoulder, pz = camTarget.z + back.z * s + rz * cam.shoulder, py = camTarget.y + back.y * s; if (py < DW.height(px, pz) + 0.5) { hit = Math.max(0.6, s - 0.35); break; } }
    camSm.col = hit < camSm.col ? hit : K.damp(camSm.col, hit, 2.2, dt);   // in fast, out slow
    var dist = Math.min(want, camSm.col);
    camPos.set(camTarget.x + back.x * dist + rx * cam.shoulder, camTarget.y + back.y * dist, camTarget.z + back.z * dist + rz * cam.shoulder);
    camPos.y = Math.max(camPos.y, DW.height(camPos.x, camPos.z) + 0.4, DW.WATER + 0.25);
    camera.position.copy(camPos);
    camera.rotation.set(-cam.pitch, cam.yaw, 0, 'YXZ');
    var sk = Math.min(1.2, c.shake) * (S.get('cameraShake') === false ? 0 : 1);
    if (sk > 0.001) {
      camSm.shT += dt * (18 + sk * 14); var T2 = camSm.shT, a = sk * (0.6 + sk * 0.4);
      var nx = Math.sin(T2 * 1.13) + Math.sin(T2 * 2.71 + 1.3) * 0.5, ny = Math.sin(T2 * 1.37 + 2.1) + Math.sin(T2 * 3.07) * 0.5, nr = Math.sin(T2 * 0.93 + 4.2) + Math.sin(T2 * 2.3 + 0.7) * 0.5;
      camera.position.x += rx * nx * a * 0.2; camera.position.z += rz * nx * a * 0.2; camera.position.y += ny * a * 0.18;
      camera.rotation.x += ny * a * 0.008; camera.rotation.z += nr * a * 0.02;
    }
    c.shake = Math.max(0, c.shake - dt * 2.2);
    var fov = (S.get('fov') || 72) + (hunter.sprinting ? 5 : 0) + (riding ? Math.min(10, Math.hypot(bird.vel.x, bird.vel.z) * 0.35) : 0) - (aiming && hunter.weapon === 'caster' ? 12 : 0);
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = K.damp(camera.fov, fov, 6, dt); camera.updateProjectionMatrix(); }
    // Keen Sight: a light lens fringe + tighter vignette (the kit's full uFocus fringe smeared every grass blade red/cyan)
    var gu = c.stage.grade.uniforms; gu.uFocus.value = K.damp(gu.uFocus.value, focusOn ? 0.22 : 0, 8, dt); gu.uVignette.value = 0.3 + gu.uFocus.value * 0.9;
    gu.uDamage.value = Math.max(0, gu.uDamage.value - dt * 1.6, hunter.hp / hunter.maxHp < 0.25 ? 0.25 + Math.sin(c.time * 6) * 0.1 : 0);
  }

  /* ---------------------------------------------------------------- finding the Vharkhal
     The chart never shows where it is. It shows a SEARCH AREA (a guess that drifts wider as the trail goes cold),
     the claw-drag tracks you've read, the bearing of roars you've heard, where you last saw it and its nest once found.
     Reading tracks shrinks the area around where it really is; fresher tracks shrink it more. */
  function bearing(dx, dz) { return Math.atan2(dx, -dz); }   // 0 = north (-Z), clockwise
  function dirName(b) { var n = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west']; return n[((Math.round(b / (PI / 4)) % 8) + 8) % 8]; }
  function vhReset(r) {
    var a = Math.random() * 6.283, d = r * (0.35 + Math.random() * 0.3);
    VH.r = r; VH.cx = U.clamp(mon.pos.x + Math.cos(a) * d, -1200, 1200); VH.cz = U.clamp(mon.pos.z + Math.sin(a) * d, -1200, 1200);
    VH.seen = null; VH.seenT = -99; VH.lastTrack.copy(mon.pos); VH.read.length = 0; VH.studied = 0;
  }
  function vhVisible() { return mon.alive && ctx.time - VH.seenT < 3; }
  function vhUpdate(dt, t) {
    if (!mon.alive) return;
    var p = hunter.pos, d = mon.pos.distanceTo(p), dx = mon.pos.x - p.x, dz = mon.pos.z - p.z;
    if (mon.pos.distanceToSquared(VH.lastTrack) > 22 * 22) { VH.lastTrack.copy(mon.pos); if (mon.state !== 'sleep') eco.addTrack(mon.pos, mon.yaw || 0, DW.SP.vharkhal, 'vharkhal'); }
    var fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), dot = (dx * fx + dz * fz) / (d || 1);
    if (d < 45 || (d < 130 && dot > 0.5) || (hostile(mon) && d < 160)) {
      if (!vhVisible() && t - VH.seenT > 20) { ctx.hud.toast('<b>Vharkhal sighted</b> ' + Math.round(d) + ' m to the ' + dirName(bearing(dx, dz)), 'warn'); guide.see(DW.SP.vharkhal, true); }
      VH.seen = mon.pos.clone(); VH.seenT = t; VH.cx = mon.pos.x; VH.cz = mon.pos.z; VH.r = Math.min(VH.r, 50);
    } else VH.r = Math.min(420, VH.r + dt * (VH.r < 120 ? 1.6 : 0.8));   // the trail goes cold
    VH.roarT -= dt;
    if (VH.roarT <= 0) {
      VH.roarT = 40 + Math.random() * 35;
      if (!vhVisible() && d < 560 && d > 70 && mon.state !== 'sleep') {
        var b = bearing(dx, dz) + (Math.random() - 0.5) * 0.3;
        VH.bearings.push({ x: p.x, z: p.z, b: b, t: 40 }); if (VH.bearings.length > 3) VH.bearings.shift();
        var v = Math.max(0.2, 1 - d / 560); K.audio.tone(72, 1.8, { type: 'sawtooth', vol: 0.05 * v, slide: 46, attack: 0.35 }); K.audio.tone(108, 1.6, { type: 'sawtooth', vol: 0.03 * v, slide: 70, attack: 0.3, delay: 0.05 }); K.audio.noise(1.8, { vol: 0.05 * v, freq: 280, slide: 110, attack: 0.35 });
        ctx.hud.toast('A distant <b>roar</b> from the ' + dirName(b) + (d > 350 ? ', far off' : '') + '. The bearing is on your chart');
      }
    }
    for (var i = VH.bearings.length - 1; i >= 0; i--) { VH.bearings[i].t -= dt; if (VH.bearings[i].t <= 0) VH.bearings.splice(i, 1); }
    if (!VH.nest && Math.hypot(p.x - DW.NEST.x, p.z - DW.NEST.z) < 45) { VH.nest = true; save.vhNest = 1; persist(); ctx.hud.toast('You found the <b>Vharkhal\'s nest</b>. It comes back here to rest when wounded', 'good'); }
  }
  function vhStudy(trk) {
    var age = 360 - trk.t, fresh = age < 60 ? 'fresh' : age < 180 ? 'a few minutes old' : 'old';
    eco.takeTrack(trk); hunter.state = 'gather'; hunter.st0 = 0; VH.studied++;
    VH.read.push({ x: trk.pos.x, z: trk.pos.z, b: bearing(Math.sin(trk.yaw), Math.cos(trk.yaw)) }); if (VH.read.length > 12) VH.read.shift();
    if (!mon.alive) { ctx.hud.toast('Old Vharkhal tracks. This one is already dead'); return; }
    var k = age < 60 ? 0.5 : age < 180 ? 0.62 : 0.78;
    VH.r = Math.max(age < 60 ? 55 : 80, VH.r * k);
    var a = Math.random() * 6.283, off = VH.r * (0.15 + Math.random() * 0.4);
    VH.cx = mon.pos.x + Math.cos(a) * off; VH.cz = mon.pos.z + Math.sin(a) * off;
    guide.study(DW.SP.vharkhal, 1);
    K.audio.tone(520, 0.18, { type: 'triangle', vol: 0.06 }); K.audio.tone(780, 0.24, { type: 'triangle', vol: 0.05, delay: 0.12 });
    ctx.hud.toast('Claw-drag tracks, <b>' + fresh + '</b>, heading ' + dirName(VH.read[VH.read.length - 1].b) + '. Search area narrowed to ~' + Math.round(VH.r * 2) + ' m', 'good');
    if (VH.studied === 1) K.oc.earn(5, 'Read Vharkhal tracks', 'vh-track-' + save.hunts);
  }
  function vhText() {
    if (!mon.alive) return 'The Vharkhal is down. Carve it, then a new one will claim the steppe.';
    if (vhVisible()) return 'The Vharkhal is in sight.';
    return 'Vharkhal search area ~' + Math.round(VH.r * 2) + ' m across · ' + VH.studied + ' track' + (VH.studied === 1 ? '' : 's') + ' read' + (VH.seenT > 0 ? ' · last seen ' + Math.max(1, Math.round((ctx.time - VH.seenT) / 60)) + ' min ago' : '') + '.';
  }
  /* draws the Vharkhal clues onto any map. toPx(x,z) -> [px,py]; ppm = pixels per metre */
  function mapExtras(g, toPx, ppm, W, H, small) {
    var t = ctx.time, P = hunter.pos, px;
    if (VH.nest || save.vhNest) { px = toPx(DW.NEST.x, DW.NEST.z); g.strokeStyle = '#ffb070'; g.lineWidth = small ? 3 : 2; g.beginPath(); g.arc(px[0], px[1], small ? 11 : 6, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,176,112,.35)'; g.fill(); txt(g, px[0], px[1] + (small ? 28 : 17), 'NEST', '#ffd0a0', small); }
    // roar bearings
    VH.bearings.forEach(function (q) {
      var a = Math.min(1, q.t / 10), o = toPx(q.x, q.z), L = 650 * ppm, e1 = q.b - 0.12, e2 = q.b + 0.12;
      var grd = g.createLinearGradient(o[0], o[1], o[0] + Math.sin(q.b) * L, o[1] - Math.cos(q.b) * L); grd.addColorStop(0, 'rgba(255,120,80,' + 0.32 * a + ')'); grd.addColorStop(1, 'rgba(255,120,80,0)');
      g.fillStyle = grd; g.beginPath(); g.moveTo(o[0], o[1]); g.lineTo(o[0] + Math.sin(e1) * L, o[1] - Math.cos(e1) * L); g.lineTo(o[0] + Math.sin(e2) * L, o[1] - Math.cos(e2) * L); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,150,110,' + 0.8 * a + ')'; g.setLineDash([small ? 10 : 5, small ? 8 : 4]); g.lineWidth = small ? 2 : 1.2; g.beginPath(); g.moveTo(o[0], o[1]); g.lineTo(o[0] + Math.sin(q.b) * L, o[1] - Math.cos(q.b) * L); g.stroke(); g.setLineDash([]);
    });
    // tracks you've read: little claw arrows pointing the way it went
    VH.read.forEach(function (q) { var c = toPx(q.x, q.z); claw(g, c[0], c[1], q.b, small ? 1.6 : 1, '#d8b4ff'); });
    // fresh tracks within sight on the chart
    if (small) eco.tracks.forEach(function (q) { if (q.kind !== 'vharkhal' || Math.hypot(q.pos.x - P.x, q.pos.z - P.z) > 70) return; var c = toPx(q.pos.x, q.pos.z); claw(g, c[0], c[1], bearing(Math.sin(q.yaw), Math.cos(q.yaw)), 1.2, 'rgba(216,180,255,.6)'); });
    if (!mon.alive) { if (mon.carves < mon.maxCarves) { px = toPx(mon.pos.x, mon.pos.z); g.fillStyle = '#ffb070'; g.beginPath(); g.arc(px[0], px[1], small ? 9 : 5, 0, 7); g.fill(); txt(g, px[0], px[1] - (small ? 16 : 10), 'CARVE', '#ffd0a0', small); } return; }
    if (vhVisible()) {
      px = toPx(mon.pos.x, mon.pos.z); var pr = (small ? 10 : 6) + Math.sin(t * 6) * 2;
      g.fillStyle = '#ff5a3a'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.arc(px[0], px[1], small ? 9 : 5, 0, 7); g.stroke(); g.fill();
      g.strokeStyle = 'rgba(255,90,58,.7)'; g.beginPath(); g.arc(px[0], px[1], pr + 6, 0, 7); g.stroke(); txt(g, px[0], px[1] - (small ? 20 : 12), 'VHARKHAL', '#ffd2a8', small);
      return;
    }
    if (VH.seen) { px = toPx(VH.seen.x, VH.seen.z); g.strokeStyle = 'rgba(255,130,100,.8)'; g.lineWidth = small ? 3 : 2; var s2 = small ? 8 : 5; g.beginPath(); g.moveTo(px[0] - s2, px[1] - s2); g.lineTo(px[0] + s2, px[1] + s2); g.moveTo(px[0] + s2, px[1] - s2); g.lineTo(px[0] - s2, px[1] + s2); g.stroke(); txt(g, px[0], px[1] + (small ? 24 : 15), 'last seen ' + Math.max(1, Math.round((t - VH.seenT) / 60)) + 'm ago', 'rgba(255,190,170,.85)', small); }
    // the search area
    var cc = toPx(VH.cx, VH.cz), R = VH.r * ppm, pulse = 0.5 + 0.5 * Math.sin(t * 2.2);
    var rg = g.createRadialGradient(cc[0], cc[1], R * 0.1, cc[0], cc[1], R); rg.addColorStop(0, 'rgba(255,90,58,' + (0.16 + pulse * 0.06) + ')'); rg.addColorStop(1, 'rgba(255,90,58,0.03)');
    g.fillStyle = rg; g.beginPath(); g.arc(cc[0], cc[1], R, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,120,80,.85)'; g.lineWidth = small ? 2.5 : 1.5; g.setLineDash([small ? 12 : 6, small ? 9 : 5]); g.lineDashOffset = -t * 8; g.beginPath(); g.arc(cc[0], cc[1], R, 0, 7); g.stroke(); g.setLineDash([]);
    var onScreen = cc[0] > -R && cc[0] < W + R && cc[1] > -R && cc[1] < H + R;
    if (onScreen) txt(g, U.clamp(cc[0], small ? 150 : 80, W - (small ? 150 : 80)), U.clamp(cc[1] - R - (small ? 12 : 6), small ? 24 : 14, H - 10), 'VHARKHAL SEARCH AREA', '#ffb090', small);
    else if (small) {   // off the chart: an edge arrow pointing at it
      var ang = Math.atan2(cc[0] - W / 2, -(cc[1] - H / 2)), ex = W / 2 + Math.sin(ang) * (W / 2 - 34), ey = H / 2 - Math.cos(ang) * (H / 2 - 30);
      ex = U.clamp(ex, 34, W - 34); ey = U.clamp(ey, 30, H - 30);
      g.save(); g.translate(ex, ey); g.rotate(ang); g.fillStyle = '#ff7a50'; g.beginPath(); g.moveTo(0, -16); g.lineTo(11, 8); g.lineTo(-11, 8); g.closePath(); g.fill(); g.restore();
      var dd = Math.max(0, Math.hypot(VH.cx - P.x, VH.cz - P.z) - VH.r); txt(g, U.clamp(ex, 110, W - 110), ey + (ey > H / 2 ? -22 : 34), 'SEARCH AREA ' + Math.round(dd) + ' m', '#ffb090', true);
    }
  }
  function claw(g, x, y, b, s, col) { g.save(); g.translate(x, y); g.rotate(b); g.strokeStyle = col; g.lineWidth = 2 * s; g.lineCap = 'round'; for (var k = -1; k <= 1; k++) { g.beginPath(); g.moveTo(k * 4 * s, 5 * s); g.lineTo(k * 2.5 * s, -5 * s); g.stroke(); } g.restore(); }
  function txt(g, x, y, s, col, big) { g.font = '600 ' + (big ? 19 : 11) + 'px "Space Grotesk", sans-serif'; g.textAlign = 'center'; g.fillStyle = 'rgba(0,0,0,.75)'; g.fillText(s, x + 1, y + 1); g.fillStyle = col; g.fillText(s, x, y); }

  /* a detailed topographic tile around the hunter (2 m per pixel, contour every 8 m), rebuilt as you travel */
  var topo = null;
  /* topographic tile under the chart. Built a few rows per frame on a spare canvas and swapped in when done,
     so moving across the map never stalls a frame. */
  var topoJob = null;
  function topoTile(P) {
    var nb = Object.keys(save.biomes).length;
    var need = !topo || Math.abs(P.x - topo.cx) > 110 || Math.abs(P.z - topo.cz) > 90 || topo.nb !== nb;
    if (need && !topoJob) {
      var TW = 360, TH = 200, MPP = 3, cv = document.createElement('canvas'); cv.width = TW; cv.height = TH;
      topoJob = { cv: cv, g: cv.getContext('2d', { willReadFrequently: true }), TW: TW, TH: TH, MPP: MPP, cx: Math.round(P.x), cz: Math.round(P.z), nb: nb, j: 0, hs: new Float32Array((TW + 1) * (TH + 1)), hj: 0,
        img: null, cols: DW.BIOMES.map(function (b) { var c = new THREE.Color(b.map); return [c.r * 255, c.g * 255, c.b * 255]; }), known: DW.BIOMES.map(function (b) { return !!save.biomes[b.id]; }) };
      topoJob.img = topoJob.g.createImageData(TW, TH);
    }
    if (topoJob) {
      var J = topoJob, TW2 = J.TW, rows = topo ? 14 : J.TH + 1, t0 = performance.now();   // the first tile is built at once
      while (rows-- > 0 && J.hj <= J.TH) { for (var i = 0; i <= TW2; i++) J.hs[J.hj * (TW2 + 1) + i] = DW.height(J.cx + (i - TW2 / 2) * J.MPP, J.cz + (J.hj - J.TH / 2) * J.MPP); J.hj++; if (topo && performance.now() - t0 > 3) break; }
      var d = J.img.data;
      while (J.j < J.TH && J.j < J.hj - 1 && (!topo || performance.now() - t0 < 4)) {
        var j = J.j;
        for (i = 0; i < TW2; i++) {
          var x = J.cx + (i - TW2 / 2) * J.MPP, z = J.cz + (j - J.TH / 2) * J.MPP, h = J.hs[j * (TW2 + 1) + i], hx = J.hs[j * (TW2 + 1) + i + 1] - h, hz = J.hs[(j + 1) * (TW2 + 1) + i] - h;
          var bi = DW.biomeAt(x, z), c = J.cols[bi], gr = DW.grass(x, z);
          var shade = U.clamp(1.0 - (hx * 0.9 + hz * 0.6) * 0.12, 0.45, 1.45);
          var r = c[0] * (0.78 + gr * 0.22), gg = c[1] * (0.85 + gr * 0.2), b = c[2] * 0.9;
          r *= shade; gg *= shade; b *= shade;
          if (h < DW.WATER) { var dd = Math.min(1, (DW.WATER - h) / 6); r = 52 - dd * 26; gg = 98 - dd * 34; b = 126 - dd * 26; if (h > DW.WATER - 0.5) { r += 40; gg += 40; b += 30; } }
          var lv = DW.lava(x, z); if (lv > 0.05) { r += (255 - r) * lv; gg += (120 - gg) * lv; b *= 1 - lv; }
          if (Math.floor(h / 8) !== Math.floor((h + Math.max(Math.abs(hx), Math.abs(hz))) / 8) && h > DW.WATER) { var k2 = Math.floor(h / 8) % 5 === 0 ? 0.55 : 0.75; r *= k2; gg *= k2; b *= k2; }   // contour lines (bold every 40 m)
          if (!J.known[bi]) { var v = (r + gg + b) / 3 * 0.35; r = v; gg = v; b = v * 1.15; }
          var q = (j * TW2 + i) * 4; d[q] = r; d[q + 1] = gg; d[q + 2] = b; d[q + 3] = 255;
        }
        J.j++;
      }
      if (J.j >= J.TH) { J.g.putImageData(J.img, 0, 0); topo = { canvas: J.cv, cx: J.cx, cz: J.cz, mpp: J.MPP, w: J.TW, h: J.TH, nb: J.nb }; topoJob = null; }
    }
    return topo;
  }
  /* the hunter's chart: replaces the old compass strip. North is up, you're in the middle, ~600 m across. */
  /* The chart is drawn in two layers. The terrain (world map + topo tile + 100 m grid) is composited once onto an
     oversized offscreen canvas and only rebuilt when you travel ~150 m, the topo tile changes or a land is discovered;
     each redraw is then one unscaled copy of it + a cached vignette + the live markers. The backing store is sized to
     the chart's real on-screen pixels (it used to be 880x340 for a 360 px wide element). */
  var chartL = { cs: 0, st: null, vg: null };
  function chartScale() {
    var dpr = window.devicePixelRatio || 1, ui0 = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--k-ui')) || 1;
    return U.clamp(Math.ceil(300 * dpr * ui0 * 1.3 / 880 * 20) / 20, 0.5, 1);
  }
  function chartStatic(P, W, H, span, ppm, b, tp, CS) {
    var L = chartL.st, nb = Object.keys(save.biomes).length;
    if (L && L.tp === tp && L.nb === nb && L.cs === CS && Math.abs(P.x - L.x) < W * 0.24 / ppm && Math.abs(P.z - L.z) < H * 0.26 / ppm) return L;
    var SW = Math.ceil(W * 1.5 * CS), SH = Math.ceil(H * 1.6 * CS), cv = L && L.cs === CS ? L.cv : document.createElement('canvas');
    if (cv.width !== SW) cv.width = SW; if (cv.height !== SH) cv.height = SH;
    var g = cv.getContext('2d', { willReadFrequently: true }), sx = Math.round(P.x), sz = Math.round(P.z), wm = SW / CS / ppm, hm = SH / CS / ppm, x0 = sx - wm / 2, z0 = sz - hm / 2;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#16120e'; g.fillRect(0, 0, SW, SH);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    var bp = b.ppm; g.drawImage(b.canvas, (x0 + 1400) * bp, (z0 + 1400) * bp, wm * bp, hm * bp, 0, 0, SW, SH);
    if (tp) g.drawImage(tp.canvas, (x0 - (tp.cx - tp.w * tp.mpp / 2)) / tp.mpp, (z0 - (tp.cz - tp.h * tp.mpp / 2)) / tp.mpp, wm / tp.mpp, hm / tp.mpp, 0, 0, SW, SH);
    g.strokeStyle = 'rgba(255,230,200,.09)'; g.lineWidth = 1; g.beginPath();
    for (var gx = Math.ceil(x0 / 100) * 100; gx < x0 + wm; gx += 100) { var x = Math.round((gx - x0) * ppm * CS) + 0.5; g.moveTo(x, 0); g.lineTo(x, SH); }
    for (var gz = Math.ceil(z0 / 100) * 100; gz < z0 + hm; gz += 100) { var y = Math.round((gz - z0) * ppm * CS) + 0.5; g.moveTo(0, y); g.lineTo(SW, y); }
    g.stroke();
    return (chartL.st = { cv: cv, x: sx, z: sz, x0: x0, z0: z0, tp: tp, nb: nb, cs: CS });
  }
  function chartVignette(W, H, CS) {
    if (chartL.vg && chartL.vg.cs === CS) return chartL.vg.cv;
    var cv = document.createElement('canvas'); cv.width = Math.round(W * CS); cv.height = Math.round(H * CS);
    var g = cv.getContext('2d', { willReadFrequently: true }); g.scale(CS, CS);
    var wash = g.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.62); wash.addColorStop(0, 'rgba(30,22,14,0)'); wash.addColorStop(1, 'rgba(18,12,8,.6)'); g.fillStyle = wash; g.fillRect(0, 0, W, H);
    chartL.vg = { cv: cv, cs: CS }; return cv;
  }
  function drawChart() {
    var bk = ui.chartCs.length > 1 ? 1 - ui.chartI : 0, BF = ui.chartCs[bk], g = ui.chartGs[bk];
    var W = 880, H = 340, P = hunter.pos, span = 600, ppm = W / span, b = guide.base(), tp = topoTile(P);
    function toPx(x, z) { return [W / 2 + (x - P.x) * ppm, H / 2 + (z - P.z) * ppm]; }
    if (!chartL.cs || (PERF.frameN & 255) === 0) { var cs0 = chartScale(); if (cs0 !== chartL.cs) { chartL.cs = cs0; ui.chartCs.forEach(function (cv) { cv.width = Math.round(W * cs0); cv.height = Math.round(H * cs0); }); } }
    var CS = chartL.cs, L = chartStatic(P, W, H, span, ppm, b, tp, CS);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, BF.width, BF.height);
    g.setTransform(CS, 0, 0, CS, 0, 0); g.save();
    g.beginPath(); if (g.roundRect) g.roundRect(0, 0, W, H, 26); else g.rect(0, 0, W, H); g.clip();
    g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingEnabled = false;
    g.drawImage(L.cv, Math.round((P.x - span / 2 - L.x0) * ppm * CS), Math.round((P.z - H / ppm / 2 - L.z0) * ppm * CS), BF.width, BF.height, 0, 0, BF.width, BF.height);
    g.drawImage(chartVignette(W, H, CS), 0, 0);
    g.imageSmoothingEnabled = true; g.setTransform(CS, 0, 0, CS, 0, 0);
    // camps, contract, monsters you know about, Skiprunner
    DW.camps.forEach(function (cp) { if (!save.camps[cp.id]) return; var c = toPx(cp.x, cp.z); g.fillStyle = '#7df9ff'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(c[0], c[1] - 12); g.lineTo(c[0] + 10, c[1] + 8); g.lineTo(c[0] - 10, c[1] + 8); g.closePath(); g.stroke(); g.fill(); txt(g, c[0], c[1] + 30, cp.name.toUpperCase(), '#bff6ff', true); });
    if (save.contract) { var cm = eco.monsterBySp(save.contract.id); if (cm && cm.alive) { var ca = toPx(cm.home.x, cm.home.z); g.strokeStyle = 'rgba(255,211,110,.8)'; g.setLineDash([10, 8]); g.lineWidth = 2.5; g.beginPath(); g.arc(ca[0], ca[1], 110 * ppm, 0, 7); g.stroke(); g.setLineDash([]); } }
    eco.monsters.forEach(function (m) { if (m.dormant || !m.alive) return; var d = m.pos.distanceTo(P); if (!((m.spotted && d < 260) || m.tracked > 0 || m === lockT)) return; var c = toPx(m.pos.x, m.pos.z); g.fillStyle = DW.ELEMENTS[m.sp.element].color; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.arc(c[0], c[1], 8, 0, 7); g.stroke(); g.fill(); txt(g, c[0], c[1] - 16, m.sp.name.toUpperCase(), '#ffe0c8', true); });
    if (!hunter.riding) { var bc = toPx(bird.pos.x, bird.pos.z); g.fillStyle = '#7dffb2'; g.beginPath(); g.arc(bc[0], bc[1], 6, 0, 7); g.fill(); }
    mapExtras(g, toPx, ppm, W, H, true);
    // you: view cone + arrow
    var fb = bearing(-Math.sin(cam.yaw), -Math.cos(cam.yaw)), cg = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, 120);
    cg.addColorStop(0, 'rgba(255,255,255,.28)'); cg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = cg; g.beginPath(); g.moveTo(W / 2, H / 2); g.arc(W / 2, H / 2, 120, fb - PI / 2 - 0.45, fb - PI / 2 + 0.45); g.closePath(); g.fill();
    var hb = bearing(Math.sin(hunter.yaw || 0), Math.cos(hunter.yaw || 0));
    g.save(); g.translate(W / 2, H / 2); g.rotate(hb); g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -15); g.lineTo(10, 11); g.lineTo(0, 5); g.lineTo(-10, 11); g.closePath(); g.stroke(); g.fill(); g.restore();
    // north + scale
    txt(g, W / 2, 28, 'N', '#ffd2a8', true); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2; g.beginPath(); g.moveTo(W - 150, H - 22); g.lineTo(W - 150 + 100 * ppm, H - 22); g.stroke(); txt(g, W - 150 + 50 * ppm, H - 30, '100 m', 'rgba(255,255,255,.7)', true);
    g.restore();
    g.strokeStyle = 'rgba(255,190,130,.45)'; g.lineWidth = 2; g.beginPath(); if (g.roundRect) g.roundRect(1, 1, W - 2, H - 2, 25); else g.rect(1, 1, W - 2, H - 2); g.stroke();
    if (bk !== ui.chartI) { BF.style.display = ''; ui.chartCs[ui.chartI].style.display = 'none'; ui.chartI = bk; ui.chartC = BF; }
    var cap = ui.capB ? null : ui.chart.querySelector('.cap'); if (cap) { ui.capB = cap.querySelector('b'); ui.capS = cap.querySelector('span'); }
    setT(ui.capB, !mon.alive ? 'VHARKHAL SLAIN' : vhVisible() ? 'VHARKHAL IN SIGHT' : 'FIND THE VHARKHAL');
    setT(ui.capS, vhText());
  }

  /* ---------------------------------------------------------------- how to play */
  function buildHelp() {
    helpEl = document.createElement('div'); helpEl.id = 'dw-help';
    helpEl.innerHTML = '<div class="hx"><header><div><small>DIGITAL WILDS</small><h2>How to hunt</h2></div><button class="x" aria-label="Close">×</button></header><div class="cols">' +
      '<section><h3><i>1</i>Find the Vharkhal</h3><p>The chart at the top of the screen never shows the Vharkhal itself. It shows a <b>search area</b>, a red circle where it might be, and the circle grows as the trail goes cold.</p><ul>' +
      '<li><b>Read its tracks</b>: walk over glowing claw-drag marks and press <kbd>E</kbd>. Fresh tracks shrink the search area most, and an arrow shows which way it went.</li>' +
      '<li><b>Listen</b>: when it roars, the direction of the roar is drawn on your chart. Two roars heard from different places cross near it.</li>' +
      '<li><b>Spot it</b>: once you see it, it shows on the chart until you lose sight of it. The chart then marks where you last saw it.</li>' +
      '<li>Find its <b>nest</b>. A wounded Vharkhal flies back there to sleep.</li></ul></section>' +
      '<section><h3><i>2</i>Fight it</h3><ul>' +
      '<li><kbd>LMB</kbd> Cleaver combo. Hold <kbd>LMB</kbd> to charge a slam (3 levels).</li>' +
      '<li>Hold <kbd>RMB</kbd> for <b>Keen Sight</b>: you lock on and wounds glow. <kbd>LMB</kbd> on a wound is a <b>Rend Strike</b> (×3 damage).</li>' +
      '<li><kbd>Space</kbd> dodge roll (you can\'t be hurt mid-roll). Red rings on the ground mean an attack is about to land there.</li>' +
      '<li>Break the crest, wings and tail for rare parts. Hit its head to topple it.</li>' +
      '<li><kbd>R</kbd> potion. Gather Glowmoss (<kbd>E</kbd>) to refill. Fire, venom, frost and shock hits leave a status effect: roll to put out burning, and potions cure poison.</li></ul></section>' +
      '<section><h3><i>3</i>After the hunt</h3><ul>' +
      '<li><kbd>E</kbd> carve the body (3 times). Every camp has a <b>forge</b> (gear up to Lv 10 and element infusion), a <b>fire</b> (rest until dawn or dusk) and a <b>hunt board</b> (contracts).</li>' +
      '<li>There are 9 lands and ' + DW.SPECIES.length + ' species. Everything you see, track or carve goes into the <b>Field Guide</b> (<kbd>B</kbd>). Studying a monster reveals its weakness.</li>' +
      '<li><kbd>M</kbd> full map. Click a camp you have found to fast travel there.</li>' +
      '<li><kbd>J</kbd> journal: research and Hunter Rank · <kbd>L</kbd> expedition board · <kbd>G</kbd> befriend a calm animal (hold) · <kbd>V</kbd> photo mode · <kbd>Alt</kbd>+<kbd>M</kbd> multiplayer.</li></ul></section>' +
      '</div><div class="keys"><h3>Controls</h3><div class="kg">' + CONTROLS + '<b>H</b><span>this guide (or the ? button, top left)</span></div></div>' +
      '<footer><button class="go">Begin the hunt</button><span>Reopen any time with the <b>?</b> button in the top-left corner, or press <kbd>H</kbd>.</span></footer></div>';
    document.body.appendChild(helpEl);
    helpEl.querySelector('.x').onclick = hideHelp; helpEl.querySelector('.go').onclick = hideHelp;
  }
  function showHelp(first) {
    if (guide && guide.isOpen()) guide.close();
    helpOpen = true; helpEl.classList.add('on'); helpEl.querySelector('.go').textContent = first ? 'Begin the hunt' : 'Back to the hunt';
    ctx.setUI(true); ctx.paused = true;
  }
  function hideHelp() { if (!helpOpen) return; helpOpen = false; helpEl.classList.remove('on'); ctx.paused = false; ctx.setUI(false); PERF.holdT = Math.max(PERF.holdT, 4); PERF.ft = 1 / 45; }   // let streaming settle before the governor judges

  /* ---------------------------------------------------------------- HUD */
  var hudT = 0, panelFor = null;
  function panelTarget() {
    var p = hunter.pos, best = null, bd = 1e9;
    if (lockT) return lockT;
    if (mon.spotted && mon.alive) { bd = mon.pos.distanceTo(p); if (bd < 200) best = mon; else bd = 1e9; }
    var e = eco.target; if (e && e.alive && e.spotted) { var d = e.pos.distanceTo(p); if (d < bd && d < 200) best = e; }
    return best;
  }
  /* only touch the DOM when a value really changes (writing every frame forces layout work) */
  function setH(el, v) { if (el && el._h !== v) { el._h = v; el.innerHTML = v; } }
  function setT(el, v) { if (el && el._t !== v) { el._t = v; el.textContent = v; } }
  /* lock-on mark: four corner brackets that sit on the locked target (on the wound you'd Rend when one is in reach),
     with the target's name under them. One transform per frame, no layout. */
  var lockFor = null;
  function lockMark(c) {
    var el = ui.lock; if (!el) return;
    var on = !!lockT && !c.uiMode, cls = on ? 'on' + (lockWound ? ' w' : '') : '';
    if (el._c !== cls) { el._c = cls; el.className = cls; }
    if (!on) { lockFor = null; return; }
    if (lockFor !== lockT) { lockFor = lockT; setT(el.querySelector('b'), (lockT === mon ? DW.SP.vharkhal.name : lockT.sp.name).toUpperCase()); }
    var p = lockWound && lockWound.pos ? lockWound.pos : lockPtOf(lockT);
    tmp.copy(p).project(c.camera);
    var x = U.clamp((tmp.x * 0.5 + 0.5) * c.stage.width, 40, c.stage.width - 40), y = U.clamp((-tmp.y * 0.5 + 0.5) * c.stage.height, 40, c.stage.height - 40);
    if (tmp.z > 1) { x = c.stage.width / 2; y = c.stage.height * 0.4; }   // behind the camera: park it ahead until the camera turns
    var d = hunter.pos.distanceTo(p), s = U.clamp(30 / Math.max(6, d) * (lockT === mon ? 2.2 : 1 + (lockT.scale || 1) * 0.3), 0.55, 1.6);
    var tf = 'translate(' + x.toFixed(0) + 'px,' + y.toFixed(0) + 'px)', sf = 'scale(' + s.toFixed(2) + ')', br = el.firstChild;
    if (el._tf !== tf) { el._tf = tf; el.style.transform = tf; }
    if (br._tf !== sf) { br._tf = sf; br.style.transform = sf; br.nextSibling.style.transform = 'translate(-50%,' + (s * 30 + 6).toFixed(0) + 'px)'; }
  }
  function hud(dt, t, c) {
    var h = c.hud;
    // only push values that changed: the kit rewrites the bar's text node on every set()
    var hpK = Math.ceil(hunter.hp) + ' / ' + hunter.maxHp, hpF = hunter.hp / hunter.maxHp;
    if (bars.hp._k !== hpK || bars.hp._f !== hpF) { bars.hp._k = hpK; bars.hp._f = hpF; bars.hp.set(hpF, hpK); } bars.hp.tick(dt);
    if (bars.st._f !== hunter.st) { bars.st._f = hunter.st; bars.st.set(hunter.st, ''); } bars.st.tick(dt);
    for (var i = nums.length - 1; i >= 0; i--) {
      var n = nums[i]; n.t += dt; n.p.y += dt * 1.2;
      tmp.copy(n.p).project(c.camera);
      if (tmp.z > 1 || n.t > 1.1) { if (n.t > 1.1) { n.el.remove(); nums.splice(i, 1); continue; } n.el.style.opacity = 0; continue; }
      n.el.style.transform = 'translate(' + ((tmp.x * 0.5 + 0.5) * c.stage.width).toFixed(1) + 'px,' + ((-tmp.y * 0.5 + 0.5) * c.stage.height).toFixed(1) + 'px) scale(' + (n.t < 0.1 ? 1.4 - n.t * 4 : 1).toFixed(2) + ')';
      n.el.style.opacity = n.t > 0.7 ? (1.1 - n.t) / 0.4 : 1;
    }
    var chK = (focusOn || hunter.weapon === 'caster') + (focusOn ? 'focus' : 'ring');
    if (ui.chK !== chK) { ui.chK = chK; h.crosshair(focusOn || hunter.weapon === 'caster', focusOn ? 'focus' : 'ring'); }
    ui.focus.classList.toggle('on', focusOn);
    lockMark(c);
    hudT += dt; if (hudT < 0.1) return; var hdt = Math.min(0.5, hudT); hudT = 0;
    // monster panel
    var M = panelTarget();
    if (M) {
      var isV = M === mon, sp = isV ? DW.SP.vharkhal : M.sp;
      ui.mon.classList.add('on');
      if (panelFor !== M) {
        panelFor = M; setT(ui.mon.querySelector('.n b'), sp.name.toUpperCase());
        var kn = guide.level(sp) >= 2 || save.hunted[sp.id];
        setH(ui.mon.querySelector('.meta'), '<span class="rk">' + new Array((sp.rank || 2) + 1).join('★') + (sp.apex ? ' APEX' : '') + '</span>' +
          '<span style="color:' + DW.ELEMENTS[sp.element || 'none'].color + '">' + DW.ELEMENTS[sp.element || 'none'].name + '</span>' +
          '<span>weak: ' + (kn ? '<b style="color:' + DW.ELEMENTS[sp.weak || 'none'].color + '">' + DW.ELEMENTS[sp.weak || 'none'].name + '</b>' : '<i>study it to learn</i>') + '</span>');
      }
      var f = M.hp / M.maxHp, fs = 'scaleX(' + f.toFixed(3) + ')', hpI = ui.mon.querySelector('.hp i');
      if (hpI.style.transform !== fs) { hpI.style.transform = fs; ui.mon.querySelector('.hp u').style.transform = fs; }   // u = pale damage trail (CSS delay)
      var st = M.state, tag = st === 'sleep' ? 'SLEEPING' : st === 'flee' ? 'FLEEING' : st === 'topple' ? 'TOPPLED' : M.enraged ? 'ENRAGED' : st === 'nest' ? 'AT NEST' : st === 'clash' ? 'TURF WAR' : st === 'feed' ? 'FEEDING' : '';
      var em = ui.mon.querySelector('em'); if (em.textContent !== tag) { setT(em, tag); em.className = tag ? 'on t-' + tag.toLowerCase().replace(/\s/g, '') : ''; }
      var parts;
      if (isV) parts = ['head', 'wingL', 'wingR', 'tail'].map(function (k) { var pp = mon.parts[k]; return '<span class="' + (pp.broken ? 'broken' : '') + '">' + { head: 'CREST', wingL: 'L WING', wingR: 'R WING', tail: 'TAIL' }[k] + '</span>'; }).join('');
      else parts = Object.keys(M.parts).filter(function (k) { return M.parts[k].has; }).map(function (k) { var pp = M.parts[k]; return '<span class="' + (pp.broken ? 'broken' : '') + '">' + pp.label.toUpperCase() + '</span>'; }).join('');
      var wn = M.wounds.length; setH(ui.mon.querySelector('.parts'), parts + (wn ? '<span class="wd">' + wn + ' WOUND' + (wn > 1 ? 'S' : '') + '</span>' : ''));
    } else { ui.mon.classList.remove('on'); panelFor = null; }
    // weather + clock
    var W = DW.weather, left = Math.max(0, W.left), mm = Math.floor(left / 60), ss = Math.floor(left % 60);
    setT(ui.wx.querySelector('b'), W.phase); var wxC = 'p-' + W.phase.toLowerCase(); if (ui.wx.className !== wxC) ui.wx.className = wxC;
    setT(ui.wx.querySelector('small'), W.nextName + ' in ' + mm + ':' + (ss < 10 ? '0' : '') + ss);
    var wxT = 'scaleX(' + (1 - left / W.dur).toFixed(3) + ')', wxI = ui.wx.querySelector('.t i'); if (wxI._tf !== wxT) { wxI._tf = wxT; wxI.style.transform = wxT; }
    setT(ui.wx.querySelector('.clk'), DW.time.label() + ' · ' + (curBiome >= 0 ? DW.BIOMES[curBiome].name : ''));
    // status
    var sh = Object.keys(statusFx).filter(function (k) { return statusFx[k] > 0; }).map(function (k) { return '<span style="--c:' + STATUS[k].col + '">' + STATUS[k].name + ' <i>' + Math.ceil(statusFx[k]) + '</i></span>'; }).join('');
    setH(ui.status, sh);
    // gear
    var g = ui.gear, cl = hunter.weapon === 'cleaver', elx = save.element !== 'none' ? ' · ' + DW.ELEMENTS[save.element].name.toUpperCase() : '';
    var icE = g.querySelector('.ic'), icC = 'ic ' + (cl ? 'cleaver' : 'caster') + ' el-' + save.element; if (icE.className !== icC) icE.className = icC;
    setT(g.querySelector('b'), (cl ? 'CLEAVER Lv ' + hunter.weaponLv : 'ARC CASTER Lv ' + hunter.casterLv) + elx);
    setT(g.querySelector('small'), cl ? (hunter.state === 'charge' ? 'CHARGE ' + hunter.chargeLv + ' / 3' : hunter.drawn ? 'drawn' : 'on your back') : hunter.reload > 0 ? 'reloading…' : hunter.ammo + ' / ' + hunter.maxAmmo + ' bolts');
    setH(g.querySelector('.pips'), cl ? [1, 2, 3].map(function (k) { return '<i class="' + (hunter.state === 'charge' && hunter.chargeLv >= k ? 'on' : '') + '"></i>'; }).join('') : '');
    setH(g.querySelector('.pot'), '<i></i>' + hunter.potions + ' potions');
    var bdd = Math.hypot(bird.pos.x - hunter.pos.x, bird.pos.z - hunter.pos.z);
    setT(g.querySelector('.mnt'), hunter.riding ? 'RIDING · ' + Math.round(Math.hypot(bird.vel.x, bird.vel.z) * 3.6) + ' km/h' + (bird.glide ? ' · GLIDE' : '') : bird.state === 'come' ? 'Skiprunner coming…' : 'Skiprunner ' + Math.round(bdd) + ' m');
    // the chart redraws ~5x a second (4x on weak GPUs / deep governor levels: each redraw re-uploads the canvas)
    chartT -= hdt; if (chartT <= 0 && !PERF.noChart) { chartT = PERF.level >= 3 ? 0.25 : 0.19; var tc = performance.now(); drawChart(); prof('chart', tc, 0.25); }
  }
})();
