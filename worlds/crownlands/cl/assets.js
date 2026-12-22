/* CROWNLANDS assets: unpacks cl/data/*.js (deflated, base64) into typed arrays and images.
   Everything ships inside classic scripts because file:// pages may not read other files.
   CL.assets.load(progress) -> Promise. Data: see CREDITS.txt (MakeHuman CC0 bodies, Mesh2Motion CC0 motion). */
(function () {
  'use strict';
  var CL = window.CL = window.CL || {}, D = window.CLDATA || {};
  function bytes(b64) { var s = atob(b64), n = s.length, u = new Uint8Array(n); for (var i = 0; i < n; i++) u[i] = s.charCodeAt(i); return u; }
  function inflate(b64) { return new Response(new Blob([bytes(b64)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); }
  function image(b64, flip) { return createImageBitmap(new Blob([bytes(b64)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: flip ? 'flipY' : 'none' }); }
  /* [u32 header length][json][arrays] */
  function open(buf) { var n = new DataView(buf).getUint32(0, true); return { h: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), buf: buf, at: 4 + n }; }
  var A = CL.assets = { chars: {}, img: {}, tex: null, motion: null, data: {}, inflate: inflate, open: open };
  A.load = function (progress) {
    var jobs = [], done = 0, total;
    function job(f) { jobs.push(f); }
    var chars = Object.keys(D).filter(function (k) { return typeof D[k] === 'string' && k !== 'motion'; });
    job(function () { return inflate(D.motion).then(function (b) { var o = open(b); A.motion = { bones: o.h.bones, clips: o.h.clips, a: new Int16Array(b, o.at) }; D.motion = null; }); });
    chars.forEach(function (k) { job(function () { return inflate(D[k]).then(function (b) { D[k] = null; var o = open(b); if (o.h.J) A.chars[k] = o; else A.data[k] = o; }); }); });
    Object.keys(D.img || {}).forEach(function (k) { job(function () { return image(D.img[k], true).then(function (im) { D.img[k] = null; A.img[k] = im; }); }); });
    A.tex = (D.tex || []).map(function (t) { return { n: t.n, r: t.r, m: t.m, a: null, b: null }; });
    (D.tex || []).forEach(function (t, i) { ['a', 'b'].forEach(function (c) { job(function () { return image(t[c]).then(function (im) { t[c] = null; A.tex[i][c] = im; }); }); }); });
    total = jobs.length;
    return new Promise(function (ok, bad) {          // a few at a time keeps the loading screen moving
      var next = 0;
      function run() { if (next >= total) return; var f = jobs[next++]; f().then(function () { done++; if (progress) progress(done / total); if (done === total) ok(A); else run(); }, bad); }
      for (var i = 0; i < 6; i++) run();
    });
  };
})();
