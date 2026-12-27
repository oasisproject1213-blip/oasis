/* =====================================================================================
   OASIS CITY · interiors: photographed rooms behind the windows (cafes, bars, shops, homes, offices).
   Each photo covers the half circle in front of the window. The shader finds where the eye ray meets the room's walls and
   reads the photo in that direction, so furniture, walls and lamps shift as you walk past, like a real room.
   Loads after core.js, before surfaces.js. Without assets/interiors-pack.js the rooms are drawn by the shader as before.
   EXPAND: add a picture to the pack (shops 1024x768, rooms 512x384); nothing else to change.
   ===================================================================================== */
(function () {
  'use strict';
  var C = window.OC, P = window.OC_INTERIORS, U = C.U, low = false;
  try { low = JSON.parse(localStorage.getItem('nd_gfx') || '{}').q === 'low'; } catch (e) {}
  if (low) P = window.OC_INTERIORS = null;
  var NS = P ? P.shops.length : 1, NR = P ? P.rooms.length : 1;
  function tex(data, w, h, n) {
    var t = new THREE.DataTexture2DArray(data, w, h, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 1; t.needsUpdate = true; return t;
  }
  U.tInS = { value: tex(new Uint8Array(NS * 4).fill(90), 1, 1, NS) }; U.tInR = { value: tex(new Uint8Array(NR * 4).fill(90), 1, 1, NR) }; U.uInOn = { value: 0 }; U.uPix = { value: 0.0015 };
  C.GLSL += '\n' + [
    'precision highp sampler2DArray; uniform sampler2DArray tInS, tInR; uniform float uInOn, uPix;',
    // q: where the ray meets the room (metres, from the lower left corner of the window), size: window; kind 0 home, 1 shop, 2 office; h: this room's own number; eye: distance the ray has gone
    'vec3 ocRoom(vec3 q, vec2 size, float kind, float h, float eye){',
    '  vec3 v = q - vec3(size.x * 0.5, size.y * 0.5, 0.0); if (fract(h * 37.3) > 0.5) v.x = -v.x; float r = length(v);',
    '  vec2 uv = vec2(atan(v.x, max(v.z, 0.001)) / 3.14159 + 0.5, clamp(0.5 - asin(clamp(v.y / r, -1.0, 1.0)) / 2.35619, 0.002, 0.998));',
    '  float px = eye * uPix / max(r, 0.5), k = fract(h * 91.7); vec3 c;',
    '  if (kind > 0.5 && kind < 1.5) c = textureLod(tInS, vec3(uv, floor(k * ' + NS + '.0)), log2(max(px * 326.0, 1.0))).rgb;',
    '  else c = textureLod(tInR, vec3(uv, kind > 1.5 ? ' + (NR - 3) + '.0 + floor(k * 3.0) : floor(k * ' + Math.max(1, NR - 3) + '.0)), log2(max(px * 163.0, 1.0))).rgb;',
    '  return c * c * 0.62; }'
  ].join('\n');
  if (!P) return;
  function load(src, w, h) {
    var n = src.length, out = new Uint8Array(w * h * 4 * n), cv = document.createElement('canvas'); cv.width = w; cv.height = h; var g = cv.getContext('2d', { willReadFrequently: true });
    return Promise.all(src.map(function (s, i) { return C.image(s).then(function (im) { g.drawImage(im, 0, 0, w, h); out.set(g.getImageData(0, 0, w, h).data, i * w * h * 4); src[i] = null; }); })).then(function () { return out; });
  }
  Promise.all([load(P.shops, 1024, 768).then(function (d) { return C.stack(d, 1024, 768, NS, false, 1, function (d) { return tex(d, 1024, 768, NS); }); }), load(P.rooms, 512, 384).then(function (d) { return C.stack(d, 512, 384, NR, false, 1, function (d) { return tex(d, 512, 384, NR); }); })]).then(function (d) {
    var a = U.tInS.value, b = U.tInR.value; U.tInS.value = d[0]; U.tInR.value = d[1]; a.dispose(); b.dispose(); U.uInOn.value = 1;
  }, function () { console.warn('OASIS CITY: an interior picture did not load, keeping the drawn rooms'); });
})();
