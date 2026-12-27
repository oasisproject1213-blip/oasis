/* OASIS CITY speed test (measurement only; loaded by city-perf.html, never by the game). */
(function () {
  var T0 = performance.now(), Q = new URLSearchParams(location.search), TS = +(Q.get('ts') || 1), done = 0;
  function log() { console.log('CITYPERF ' + ((performance.now() - T0) / 1000).toFixed(1) + 's ' + [].slice.call(arguments).join(' ')); }
  log('start dpr', devicePixelRatio, 'win', innerWidth + 'x' + innerHeight, 'mem', navigator.deviceMemory, 'cores', navigator.hardwareConcurrency);
  try { new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { if (e.duration >= 250) log('longtask', Math.round(e.duration)); }); }).observe({ entryTypes: ['longtask'] }); } catch (e) {}
  addEventListener('error', function (e) { log('error', e.message || (e.target && e.target.src)); }, true);
  document.addEventListener('webglcontextlost', function () { log('CONTEXT LOST'); }, true);
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms * TS); }); }
  function until(f, ms) { return new Promise(function (r) { var t0 = performance.now(); (function k() { var v = 0; try { v = f(); } catch (e) {} if (v || performance.now() - t0 > ms) r(v); else setTimeout(k, 200); })(); }); }
  var ft = [], last = 0; (function fr(t) { if (last) ft.push(t - last); last = t; requestAnimationFrame(fr); })(0);
  var gl, ext, on = 0, cur = null, wq = [], free = [], G = {}, fr = 0, cpu = {}, st = [], calls = 0, tris = 0, noSh = 0, noDraw = 0;
  function sw(l) { if (!ext) return; if (cur) { gl.endQuery(ext.TIME_ELAPSED_EXT); wq.push(cur); cur = null; } if (l && on) { var q = free.pop() || gl.createQuery(); cur = { q: q, l: l }; gl.beginQuery(ext.TIME_ELAPSED_EXT, q); } }
  function poll() { while (wq.length && gl.getQueryParameter(wq[0].q, gl.QUERY_RESULT_AVAILABLE)) { var w = wq.shift(), g = G[w.l] || (G[w.l] = [0, 0]); g[0] += gl.getQueryParameter(w.q, gl.QUERY_RESULT) / 1e6; g[1]++; free.push(w.q); } }
  function push(l) { st.push(l); sw(l); } function pop() { st.pop(); sw(st[st.length - 1]); }
  function tm(n, f) { return function () { var a = performance.now(); try { return f.apply(this, arguments); } finally { cpu[n] = (cpu[n] || 0) + performance.now() - a; } }; }
  function hook() {
    gl = ren.getContext(); ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); log('timer', !!ext);
    step = tm('step', step); view = tm('view', view); tileCull = tm('cull', tileCull); pedDraw = tm('ped', pedDraw); HERO.tick = tm('hero', HERO.tick); C.ticks = C.ticks.map(function (f, i) { return tm('tick' + i, f); });
    var cr = comp.render.bind(comp), r0 = ren.render, sh0 = ren.shadowMap.render;
    comp.render = tm('render', function (d) { if (noDraw) return; ren.info.autoReset = false; ren.info.reset(); cr(d); calls += ren.info.render.calls; tris += ren.info.render.triangles; if (on) { fr++; poll(); } });
    ren.render = function (s, c) { push(c.isOrthographicCamera ? 'quad' : c === cam ? 'main' : 'other'); try { return r0.apply(ren, arguments); } finally { pop(); } };
    ren.shadowMap.render = function () { if (noSh) return; push('shadow'); try { return sh0.apply(this, arguments); } finally { pop(); } };
    comp.passes.forEach(function (p, i) { var o = p.render, n = i + (p.constructor.name || '') + (p.strength != null ? 'bloom' : ''); p.render = function () { push('P' + n); try { return o.apply(p, arguments); } finally { pop(); } }; });
  }
  var C;
  function reset() { ft.length = 0; G = {}; fr = 0; cpu = {}; calls = tris = 0; }
  function stats(l) {
    var a = ft.splice(0), s = a.slice().sort(function (x, y) { return x - y; }), sum = a.reduce(function (x, y) { return x + y; }, 0), n = Math.max(1, fr); if (!a.length) return log(l, 'no frames');
    var g = Object.keys(G).map(function (k) { return [k, G[k][0] / n]; }).sort(function (x, y) { return y[1] - x[1]; });
    log(l, 'fps', (1000 * a.length / sum).toFixed(1), 'p50', s[a.length >> 1].toFixed(0), 'p95', s[Math.floor(a.length * 0.95)].toFixed(0), 'max', s[a.length - 1].toFixed(0), '| cpu', Object.keys(cpu).map(function (k) { return [k, cpu[k] / a.length]; }).filter(function (x) { return x[1] > 0.15; }).sort(function (x, y) { return y[1] - x[1]; }).map(function (x) { return x[0] + '=' + x[1].toFixed(1); }).join(' '),
      '| gpu', g.reduce(function (x, y) { return x + y[1]; }, 0).toFixed(1), g.slice(0, 9).map(function (x) { return x[0] + '=' + x[1].toFixed(1); }).join(' '), '| calls', Math.round(calls / n), 'tris', Math.round(tris / n / 1000) + 'k', 'canvas', ren.domElement.width + 'x' + ren.domElement.height, 'tier', GFXM.gov && GFXM.gov.tier);
  }
  async function m(l, ms) { await wait(800); on = 1; reset(); await wait(ms); stats(l); on = 0; sw(null); }
  (async function () {
    await until(function () { return document.readyState === 'complete' && typeof run !== 'undefined' && typeof comp !== 'undefined' && comp && window.OC && OC.ticks; }, 6e5); C = OC;
    var d = gl0(); log('ready; gpu', d); await wait(3000); stats('menu');
    try { localStorage.setItem('nd_tut', '1'); } catch (e) {} audio = function () {}; pick(1); $('menu').style.display = 'none'; run = 1; reset_(); document.querySelectorAll('button').forEach(function (b) { if (/Skip tutorial/.test(b.textContent)) b.click(); });
    await until(function () { return C.people && C.bodies && C.bodies.Male_Adult_12 && C.MALE.length > 8; }, 3e5); log('people ready', 'progs', ren.info.programs.length, 'geo', ren.info.memory.geometries, 'tex', ren.info.memory.textures);
    hook(); await wait(6000); log('settings', JSON.stringify(GFXM.want && { q: GFXM.want.q, eff: GFXM.want.eff, res: GFXM.want.res, aa: GFXM.want.aa }), 'pr', GFXM.pr);
    var P = [['start street night', 4, 100, 0], ['gate plaza', 120, 66, 0], ['crossing far', 324, -160, 0]];
    for (var i = 0; i < P.length; i++) {
      Object.assign(pl, { x: P[i][1], z: P[i][2], h: P[i][3], v: 0 }); await wait(2500); await m(P[i][0] + ' still', 4000);
      if (i === 1) continue; K.w = 1; await m(P[i][0] + ' driving', 5000); K.w = 0; pl.v = 0; Object.assign(pl, { x: P[i][1], z: P[i][2], h: P[i][3] }); await wait(1000);
      if (i === 0) {
        noSh = 1; await m('A/B no shadows', 3000); noSh = 0; noDraw = 1; await m('A/B no drawing', 3000); noDraw = 0;
        var pr = GFXM.pr; GFXM.setPR(pr * 0.5, 1); await m('A/B half size', 3000); GFXM.setPR(pr, 1);
        for (var k = 1; k < comp.passes.length; k++) { var p = comp.passes[k]; if (!p.enabled || k === comp.passes.length - 1) continue; p.enabled = false; var o = BP === p && S.bloom; if (o) S.bloom = 0; await m('A/B off P' + k, 2000); p.enabled = true; if (o) S.bloom = o; }
      }
    }
    tdSet('day'); await wait(3000); Object.assign(pl, { x: 4, z: 100, h: 0, v: 0 }); await m('start street day', 4000);
    log('programs', ren.info.programs.length, 'log', JSON.stringify(C.log)); log('FINISHED'); document.title = 'CITYPERF FINISHED'; done = 1;
  })().catch(function (e) { log('probe failed', e.message, e.stack); log('FINISHED'); });
  function reset_() { window.eval('reset()'); }
  function gl0() { var g = ren.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; }
})();
