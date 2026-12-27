/* =====================================================================================
   OASIS CITY · signs: the Neo-Tokyo layer. Thousands of neon blades, stacked boards, roof signs and moving screens,
   drawn from one picture sheet in two draws. Every stack also throws its own colour on the street through the light grid.
   All names and slogans are original.
   ===================================================================================== */
(function () {
  'use strict';
  var C = window.OC, FONT = '"Yu Gothic UI","Yu Gothic","Meiryo","Hiragino Sans","Noto Sans CJK JP","Noto Sans JP",sans-serif';
  var PAL = ['#ff1f6b', '#00e5ff', '#ffb300', '#8f3dff', '#19ff8c', '#ff4a1c', '#2f6bff', '#ff3df0', '#fff04a', '#ff2a2a'];
  var V = ['ラーメン横丁', '電脳商会', '夜光虫', '未来酒場', 'カラオケ館', '焼鳥大将', '寿司銀河', '麻雀荘', '薬', '質屋', 'ホテル月光', '義体専門', '占い館', '二十四時', '居酒屋雷', '龍門湯', '喫茶ネオン', '中古電子', '拉麺', '酒', 'ゲーム塔', '餃子帝国', '虹色劇場', '修理屋', '星屑バー', '漫画城', '人形町', '零式電機', '歌舞酒', '桜', '猫', '雷'];
  var H = [['KAIRO', '回路電機'], ['MOONBOWL', '月見そば'], ['夜市', 'NIGHT MARKET'], ['VANTA', '黒騎士自動車'], ['スターダスト', 'STARDUST'], ['ORBIT 24', '二十四時間営業'], ['電光石火', 'LIGHTNING FAST'], ['HALO COLA', 'シュワッと未来'], ['カプセルホテル', 'CAPSULE'], ['KITSUNE', '狐運送'], ['ゼロ重力', 'ZERO-G CLUB'], ['PIXEL PALACE', '遊技場'], ['龍の巣', "DRAGON'S NEST"], ['SYNTH', '合成音楽'], ['大安売り', 'SALE'], ['AURORA', '極光化粧品'], ['NANO SUSHI', '回転寿司'], ['未来建設', 'MIRAI WORKS'], ['TEMPEST', '嵐タイヤ'], ['ネオン湯', 'NEON BATHS'], ['ROBO CAFÉ', 'ロボ喫茶'], ['幻', 'MABOROSHI'], ['OASIS', 'もうひとつの世界'], ['雷神', 'RAIJIN AUDIO'], ['SKYLINE', '空中庭園'], ["夜間通信", "NIGHT WIRE"], ['TAKO TAKO', 'たこ焼き'], ['GHOST LINE', '幽霊線'], ['万華鏡', 'KALEIDO'], ['HEX BANK', '六角銀行'], ['ミルクティー', 'MILK TEA'], ['ARCADIA', '夢の遊園']];
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }
  function lin(h) { return rgb(h).map(function (v) { return Math.pow(v / 255, 2.2); }); }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  // a neon tube: wide soft halo, colour, hot core
  function tube(g, col, w, draw) { g.lineJoin = g.lineCap = 'round'; g.save(); g.shadowColor = col; g.shadowBlur = w * 3.2; g.strokeStyle = col; g.lineWidth = w; draw(); draw(); g.restore(); g.strokeStyle = 'rgba(255,255,255,.82)'; g.lineWidth = w * 0.34; draw(); }
  function fit(g, t, w, px, wt) { do { g.font = (wt || 900) + ' ' + px + 'px ' + FONT; px -= 3; } while (g.measureText(t).width > w && px > 12); return px; }

  /* sign face k: vertical (w<h) or horizontal. Four looks: neon tubes on black, lit colour box, gradient board, inverted white box */
  function face(g, w, h, k, vert, r) {
    var a = PAL[k * 7 % 10], b = PAL[(k * 7 + 3 + k % 4) % 10], look = [0, 1, 0, 2, 1, 0, 2, 3][k % 8], gr; g.save(); g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
    if (look === 0) { gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0a0612'); gr.addColorStop(1, '#120818'); g.fillStyle = gr; }
    else if (look === 1) { gr = g.createLinearGradient(0, 0, vert ? 0 : w, h); var q = rgb(a); gr.addColorStop(0, a); gr.addColorStop(1, 'rgb(' + q.map(function (v) { return v * 0.55 | 0; }) + ')'); g.fillStyle = gr; }
    else if (look === 2) { gr = g.createLinearGradient(0, 0, vert ? 0 : w, vert ? h : 0); gr.addColorStop(0, a); gr.addColorStop(0.55, b); gr.addColorStop(1, a); g.fillStyle = gr; }
    else g.fillStyle = '#f3e9ff';
    g.fillRect(0, 0, w, h); var m = Math.min(w, h), e = m * 0.07, txt = look === 3 ? a : look === 0 ? a : '#fff';
    if (look === 0) { tube(g, b, m * 0.028, function () { rr(g, e, e, w - 2 * e, h - 2 * e, m * 0.09); g.stroke(); }); if (k & 1) tube(g, a, m * 0.016, function () { rr(g, e * 1.9, e * 1.9, w - 3.8 * e, h - 3.8 * e, m * 0.06); g.stroke(); }); }
    else { g.strokeStyle = look === 3 ? a : 'rgba(255,255,255,.9)'; g.lineWidth = m * 0.03; rr(g, e, e, w - 2 * e, h - 2 * e, m * 0.06); g.stroke(); }
    function word(t, x, y, px, col) { g.font = '900 ' + px + 'px ' + FONT; if (look === 0) { tube(g, col, px * 0.075, function () { g.strokeText(t, x, y); }); } else { g.save(); g.shadowColor = look === 3 ? 'transparent' : 'rgba(0,0,0,.55)'; g.shadowBlur = px * 0.12; g.fillStyle = col; g.fillText(t, x, y); g.restore(); } }
    if (vert) { var t = V[k % V.length].split(''), top = m * 0.34, n = Math.max(t.length, 3), st = (h - top * 1.7) / n, px = Math.min(w * 0.68, st * 0.92), off = (n - t.length) * st / 2; t.forEach(function (c, i) { word(c === 'ー' ? '｜' : c, w / 2, top + off + st * (i + 0.5), px, i === 0 && look === 0 ? b : txt); });
      g.fillStyle = look === 3 ? a : look === 0 ? b : '#fff'; var s = m * 0.10; if (k % 3 === 0) for (var i = 0; i < 3; i++) { g.beginPath(); g.arc(w / 2 + (i - 1) * s * 2.2, m * 0.21, s * 0.6, 0, 7); g.fill(); } else if (k % 3 === 1) { g.beginPath(); g.moveTo(w / 2, m * 0.12); g.lineTo(w / 2 + s * 1.4, m * 0.30); g.lineTo(w / 2 - s * 1.4, m * 0.30); g.fill(); } }
    else { var u = H[k % H.length], p1 = fit(g, u[0], w * 0.84, h * 0.56); word(u[0], w / 2, h * 0.42, p1, txt); g.font = '700 10px ' + FONT; var p2 = fit(g, u[1], w * 0.7, h * 0.17, 700); g.fillStyle = look === 0 ? b : look === 3 ? '#1a1030' : 'rgba(255,255,255,.95)'; g.fillText(u[1], w / 2, h * 0.80); }
    // the boxes are not perfectly even: tubes behind the acrylic
    if (look) { g.globalCompositeOperation = 'multiply'; for (i = 0; i < (vert ? 10 : 6); i++) { var c = 205 + r() * 50 | 0; g.fillStyle = 'rgb(' + c + ',' + c + ',' + c + ')'; if (vert) g.fillRect(0, h * i / 10, w, h / 10); else g.fillRect(w * i / 6, 0, w / 6, h); } }
    g.restore(); return look === 0 ? [a, b] : look === 3 ? ['#f3e9ff', a] : [a, b];
  }
  C.paintSigns = function () { // the game's own 36 sign faces, repainted sharp
    var r = C.rng(9); function re(m, w, h, k, v) { var c = document.createElement('canvas'); c.width = w; c.height = h; var g = c.getContext('2d'), col = face(g, w, h, k, v, r), t = new THREE.CanvasTexture(c); t.anisotropy = 8; m.map = t; m.color.setScalar(1); m.ocGlow = k % 8 === 0 || k % 8 === 2 || k % 8 === 5 ? 2.2 : 0.8; m.needsUpdate = true; return col; }
    C.vCol = SGT.map(function (m, k) { return re(m, 256, 1024, k, true); }); C.hCol = SGH.map(function (m, k) { return re(m, 1024, 192, k + 5, false); });
  };
  function atlas() { // left half: 32 blades 256x1024 (8 x 4); right half: 32 boards 1024x256 (2 x 16)
    var S = typeof GFXM !== 'undefined' && S0() ? 0.5 : 1, c = document.createElement('canvas'); c.width = c.height = 4096 * S; var g = c.getContext('2d'), r = C.rng(21), col = [], k; g.scale(S, S);
    var t = document.createElement('canvas'), q = t.getContext('2d');
    t.width = 256; t.height = 1024; for (k = 0; k < 32; k++) { col.push(face(q, 256, 1024, k, true, r)); g.drawImage(t, (k % 8) * 256, (k >> 3) * 1024); }
    t.width = 1024; t.height = 256; for (k = 0; k < 32; k++) { col.push(face(q, 1024, 256, k + 3, false, r)); g.drawImage(t, 2048 + (k & 1) * 1024, (k >> 1) * 256); }
    var x = new THREE.CanvasTexture(c); x.anisotropy = 8; x.flipY = false; return { t: x, col: col };
  }
  function S0() { try { return JSON.parse(localStorage.getItem('nd_gfx') || '{}').q === 'low'; } catch (e) { return false; } }

  /* kinds: 0..31 blade faces, 32..63 boards, 64.. moving screens (drawn by the shader) */
  C.planSigns = function () {
    C.paintSigns(); var A = C.signAtlas = atlas(), L = C.signList = [], F = C.signFrames = [], r = C.rng(1213), byCell = {};
    B.forEach(function (b) { var x0 = Math.floor((b.x - b.w / 2) / 40), x1 = Math.floor((b.x + b.w / 2) / 40), z0 = Math.floor((b.z - b.d / 2) / 40), z1 = Math.floor((b.z + b.d / 2) / 40); for (var i = x0; i <= x1; i++) for (var j = z0; j <= z1; j++) (byCell[i + ':' + j] = byCell[i + ':' + j] || []).push(b); });
    function height(x, z) { var c = byCell[Math.floor(x / 40) + ':' + Math.floor(z / 40)] || [], h = 0; for (var i = 0; i < c.length; i++) { var b = c[i]; if (Math.abs(b.x - x) < b.w / 2 && Math.abs(b.z - z) < b.d / 2) h = Math.max(h, b.h); } return h; }
    function quad(x, y, z, nx, nz, w, h, k, fx) { L.push([x, y, z, nx, nz, w, h, k, fx == null ? (r() < 0.05 ? 1 : r() < 0.16 ? 2 : 0) : fx, r()]); }
    function glow(x, y, z, hex, p, rg, hy) { var c = lin(hex), m = Math.max(c[0], c[1], c[2], 0.05); C.light(x, y, z, { r: c[0] / m * p, g: c[1] / m * p, b: c[2] / m * p }, rg, { ax: [0, hy, 0] }); }
    var n = 0; SHOPS.forEach(function (s) {
      if (Math.abs(s[0]) > 1500 || Math.abs(s[1]) > 1500) return; var nx = s[2], nz = s[3], fx = s[0] - nx * 0.5, fz = s[1] - nz * 0.5, hb = height(fx - nx * 1.5, fz - nz * 1.5); if (hb < 8) return; var tx = nz ? 1 : 0, tz = nz ? 0 : 1, w = s[5], sd = r() < 0.5 ? -1 : 1, q = r();
      if (q < 0.5) { // a blade or a stack of boards on an arm, both sides lit
        var out = 1.0 + r() * 0.7, ex = fx + tx * w * 0.46 * sd, ez = fz + tz * w * 0.46 * sd, y = 5.0 + r() * 1.2, top = Math.min(hb - 1.5, 9 + Math.pow(r(), 1.6) * 34), px = ex + nx * (0.45 + out / 2), pz = ez + nz * (0.45 + out / 2), first = null, y0 = y, WD = out;
        if (r() < 0.5) { while (y < top - 4) { var h = Math.min(out * 4, top - y), wd = h / 4; WD = Math.max(wd, y > y0 ? WD : 0); if (h < 4) break; var k = r() * 32 | 0; first = first || A.col[k][0]; quad(px + tx * 0.1, y + h / 2, pz + tz * 0.1, tx, tz, wd, h, k); quad(px - tx * 0.1, y + h / 2, pz - tz * 0.1, -tx, -tz, wd, h, k); y += h + 0.35; if (r() < 0.45) break; } }
        else { out = 2.2 + r() * 1.2; px = ex + nx * (0.45 + out / 2); pz = ez + nz * (0.45 + out / 2); top = Math.min(top, 24); var hh = out / 4; WD = out; while (y < top) { k = 32 + (r() * 32 | 0); first = first || A.col[k][0]; quad(px + tx * 0.1, y + hh / 2, pz + tz * 0.1, tx, tz, hh * 4, hh, k); quad(px - tx * 0.1, y + hh / 2, pz - tz * 0.1, -tx, -tz, hh * 4, hh, k); y += hh + 0.14; if (r() < 0.12) break; } }
        if (first) { F.push([px, (y0 + y) / 2, pz, tx ? 0.16 : WD + 0.12, y - y0, tx ? WD + 0.12 : 0.16]); glow(px + nx * 0.6, Math.min(7.5, y0 + 2), pz + nz * 0.6, first, 12, 17, 1.6); }
      }
      if (q > 0.55 && hb > 12) { // a big board flat on the wall above the shop
        var bw = Math.min(w * 0.92, 9), bh = bw / 4, by = 6.4 + r() * Math.min(hb - 10, 22); k = 32 + (r() * 32 | 0); quad(fx + nx * 0.34, by, fz + nz * 0.34, nx, nz, bw, bh, k); F.push([fx + nx * 0.15, by, fz + nz * 0.15, tx ? bw + 0.2 : 0.3, bh + 0.2, tx ? 0.3 : bw + 0.2]); if (by < 12) glow(fx + nx * 1.4, by - 1, fz + nz * 1.4, A.col[k][0], 10, 15, 0); }
      if (r() < 0.10 && hb > 26) { // moving screen
        var sw = Math.min(w * 1.1, 8 + r() * 5), sh = sw * (r() < 0.5 ? 1.5 : 0.6), sy = 9 + sh / 2 + r() * Math.max(0, Math.min(hb - sh - 12, 24)), kind = 64 + (r() * 6 | 0); quad(fx + nx * 0.62, sy, fz + nz * 0.62, nx, nz, sw, sh, kind, 0); F.push([fx + nx * 0.3, sy, fz + nz * 0.3, tx ? sw + 0.5 : 0.6, sh + 0.5, tx ? 0.6 : sw + 0.5]); glow(fx + nx * 2.4, Math.min(sy - sh * 0.3, 9), fz + nz * 2.4, ['#ff3d9a', '#22d3ff', '#ffb040', '#9a5cff', '#36ffa8', '#ff5a3c'][kind - 64], 34, 26, 0); }
      n++;
    });
    // tower screens: building-high pictures you can read from across the city
    B.forEach(function (b) { if (Math.abs(b.x) > 1450 || Math.abs(b.z) > 1450 || b.h < 34 || b.w < 11 || b.d < 11 || r() > 0.75) return; for (var i = 0; i < (b.h > 80 ? 4 : 2); i++) { var d = r() * 4 | 0, nx = [1, -1, 0, 0][d], nz = [0, 0, 1, -1][d], len = nx ? b.d : b.w, v = r() < 0.4, w = v ? Math.min(len * 0.35, 9) : Math.min(len * 0.8, 20), h = v ? w * 4 : w * (r() < 0.5 ? 1.5 : 0.7), y = b.h * (0.45 + r() * 0.45) - h * 0.2; if (y + h / 2 > b.h - 1) y = b.h - 1 - h / 2; if (y - h / 2 < 14) continue; var x = b.x + nx * (b.w / 2 + 0.7), z = b.z + nz * (b.d / 2 + 0.7); quad(x, y, z, nx, nz, w, h, v ? r() * 32 | 0 : 64 + (r() * 6 | 0), 0); F.push([x - nx * 0.4, y, z - nz * 0.4, nx ? 0.7 : w + 0.6, h + 0.6, nx ? w + 0.6 : 0.7]); } });
    // roof signs: big boards on frames, facing the four streets
    B.forEach(function (b) { if (Math.abs(b.x) > 1450 || Math.abs(b.z) > 1450 || b.h < 14 || b.h > 110 || b.w < 9 || b.d < 9 || r() > 0.34) return; var d = r() * 4 | 0, nx = [1, -1, 0, 0][d], nz = [0, 0, 1, -1][d], len = nx ? b.d : b.w, w = Math.min(len * 0.8, 20), h = w / 4, k = 32 + (r() * 32 | 0), x = b.x + nx * (b.w / 2 - 0.8), z = b.z + nz * (b.d / 2 - 0.8), y = b.h + 1.4 + h / 2; quad(x + nx * 0.25, y, z + nz * 0.25, nx, nz, w, h, k); quad(x - nx * 0.25, y, z - nz * 0.25, -nx, -nz, w, h, k); F.push([x, y, z, nx ? 0.34 : w + 0.3, h + 0.3, nx ? w + 0.3 : 0.34]); [-0.35, 0.35].forEach(function (s) { F.push([x + (nz ? s * w : 0), b.h + 0.7, z + (nx ? s * w : 0), 0.22, 1.5, 0.22]); }); });
  };

  var SCR = [ // six moving screens: equaliser, koi, sunrise grid, data rain, rings, scrolling bands. No text, all shapes
    'vec3 pal(float t){ return 0.5 + 0.5 * cos(6.28318 * (vec3(0.0, 0.33, 0.67) + t)); }',
    'vec3 screen(vec2 u, float k, float sd, float asp){ float t = uTime * 0.6 + sd * 40.0; vec2 p = (u - 0.5) * vec2(1.0, asp); vec3 c = vec3(0.0);',
    ' if (k < 0.5) { float i = floor(u.x * 18.0); float a = 0.35 + 0.3 * sin(i * 1.7 + t * 3.0) + 0.25 * sin(i * 0.6 - t * 4.3); float cell = step(0.18, fract(u.x * 18.0)) * step(0.25, fract(u.y * 26.0)); c = mix(vec3(1.0, 0.05, 0.42), vec3(0.15, 0.6, 1.0), u.y) * cell * (step(u.y, a) * 1.0 + 0.06); }',
    ' else if (k < 1.5) { c = vec3(0.0, 0.10, 0.25) * (1.0 + u.y); for (int j = 0; j < 4; j++) { float f = float(j); float ph = t * (0.16 + 0.05 * f) + f * 1.7; vec2 q = p - vec2(0.36 * sin(ph), 0.38 * asp * cos(ph * 0.8 + f)); vec2 d = normalize(vec2(0.36 * cos(ph), -0.30 * asp * sin(ph * 0.8 + f)) + 1e-4); q = vec2(dot(q, d), dot(q, vec2(-d.y, d.x))); q.y += 0.02 * sin(q.x * 30.0 - t * 9.0); float b = length(q * vec2(1.0, 3.2 + 6.0 * smoothstep(0.02, -0.14, q.x))); c = mix(c, mix(vec3(1.0, 0.22, 0.05), vec3(1.0, 0.9, 0.85), step(0.5, fract(q.x * 9.0 + f))), smoothstep(0.125, 0.115, b)); } }',
    ' else if (k < 2.5) { float s = length(p - vec2(0.0, 0.06)); c = mix(vec3(0.55, 0.0, 0.45), vec3(0.03, 0.0, 0.16), u.y); float su = smoothstep(0.27, 0.262, s) * step(0.12, fract((p.y + t * 0.05) * 16.0 + 0.3 * step(0.0, p.y))); c = mix(c, mix(vec3(1.0, 0.12, 0.35), vec3(1.0, 0.75, 0.1), clamp(p.y * 2.0 + 0.5, 0.0, 1.0)), su); if (p.y < -0.12) { float z = 0.1 / (-p.y - 0.1); c = vec3(0.06, 0.0, 0.14) + vec3(0.0, 0.8, 1.0) * max(smoothstep(0.88, 1.0, fract(z * 2.0 + t * 1.5)), smoothstep(0.9, 1.0, fract(p.x * z * 5.0 + 0.5))) * exp(-z * 0.2); } }',
    ' else if (k < 3.5) { vec2 g = vec2(floor(u.x * 24.0), floor(u.y * 24.0 * asp)); float h = h21(vec2(g.x, sd)); float y = fract(u.y + t * (0.25 + h * 0.6) + h * 7.0); c = mix(vec3(0.45, 0.15, 1.0), vec3(0.2, 1.0, 0.8), h) * pow(1.0 - y, 3.0) * step(0.35, h21(g + floor(t * 6.0))) * 1.5; }',
    ' else if (k < 4.5) { float d = length(p); float a = atan(p.y, p.x); c = pal(d * 1.2 - t * 0.25) * smoothstep(0.35, 0.5, abs(fract(d * 9.0 - t * 1.4 + sin(a * 6.0 + t) * 0.15) - 0.5) * 2.0); }',
    ' else { float b = fract((u.x + u.y * asp) * 2.2 - t * 0.5); c = mix(vec3(1.0, 0.15, 0.1), vec3(1.0, 0.65, 0.05), step(0.5, b)) * (0.6 + 0.4 * u.y); float s = length(p * vec2(1.0, 1.0)); c = mix(c, vec3(1.0, 0.97, 0.9), smoothstep(0.22, 0.213, s)); c = mix(c, vec3(0.9, 0.03, 0.12), smoothstep(0.16, 0.153, length(p * mat2(cos(t), sin(t), -sin(t), cos(t)) * vec2(1.0, 1.0 + 0.8 * abs(sin(t)))))); }',
    ' return c; }'].join('\n');
  C.buildSigns = function () {
    var L = C.signList, n = L.length, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    // sorted into 160 m chunks, one draw per visible chunk
    var ch = {}; L.forEach(function (s) { var k = Math.floor(s[0] / 480) + ':' + Math.floor(s[2] / 480); (ch[k] = ch[k] || []).push(s); });
    var uS = { value: C.U.tGlow.value }, A0 = C.signAtlas.t; if (C.sheet) C.sheet(A0.image, A0).then(function (t) { uS.value = C.signAtlas.t = t; if (t !== A0) { A0.image = null; A0.dispose(); } }); else uS.value = A0;
    var m = C.lit(new THREE.MeshStandardMaterial({ color: 0xffffff }), { key: 'sign', uniforms: { tSign: uS }, vpars: 'attribute vec4 s1, s2, s3; varying vec2 vSu; varying vec4 vSk;',
      normalV: 'objectNormal = vec3(s2.x, 0.0, s2.y);', vert: 'transformed = vec3(s1.x + s2.y * position.x * s2.z, s1.y + position.y * s2.w, s1.z - s2.x * position.x * s2.z); vSu = position.xy + 0.5; vSk = vec4(s1.w, s3.x, s3.y, s2.w / s2.z);',
      fpars: 'uniform sampler2D tSign; varying vec2 vSu; varying vec4 vSk;\n' + SCR, diffuse: [
        'float k = floor(vSk.x + 0.5); vec3 sc_; vec2 su = vSu; float dv = 0.45 + 0.55 * uNight;',
        'if (k > 63.5) { vec2 gp = su * vec2(160.0, 160.0 * vSk.w); float px = clamp(1.0 - max(fwidth(gp.x), fwidth(gp.y)) * 1.4, 0.0, 1.0); vec2 f = fract(gp) - 0.5; sc_ = screen(su, k - 64.0, vSk.z, vSk.w) * mix(1.0, 1.7 * smoothstep(0.5, 0.25, max(abs(f.x), abs(f.y))), px) * 2.6; }',
        'else { vec2 uv_ = k < 31.5 ? (vec2(mod(k, 8.0), floor(k / 8.0)) + vec2(0.004 + su.x * 0.992, 0.001 + (1.0 - su.y) * 0.998)) * vec2(0.0625, 0.25) : vec2(0.5, 0.0) + (vec2(mod(k, 2.0), floor((k - 32.0) / 2.0)) + vec2(0.001 + su.x * 0.998, 0.004 + (1.0 - su.y) * 0.992)) * vec2(0.25, 0.0625); vec3 t = texture2D(tSign, uv_).rgb; sc_ = t * t * (0.305306 * t + 0.682171) + 0.012523 * t; float lk = mod(k < 31.5 ? k : k - 29.0, 8.0); sc_ *= lk < 0.5 || abs(lk - 2.0) < 0.5 || abs(lk - 5.0) < 0.5 ? 2.3 : 0.85; }',
        'float an = 1.0; if (vSk.y > 0.5 && vSk.y < 1.5) an = 0.35 + 0.65 * step(0.22, fract(sin(floor(uTime * 13.0) + vSk.z * 91.0) * 437.5)) * step(0.1, fract(uTime * 0.13 + vSk.z)); else if (vSk.y > 1.5) an = 0.55 + 0.45 * smoothstep(-0.2, 0.2, sin(uTime * (1.5 + vSk.z * 2.0) + (vSk.w > 1.0 ? su.y * 6.0 : su.x * 6.0)));',
        'diffuseColor.rgb = vec3(0.02); cityRough = 0.12; cityMetal = 0.0; cityEm = sc_ * an * dv;'].join('\n') });
    Object.keys(ch).forEach(function (key) { var l = ch[key], q = new THREE.InstancedBufferGeometry(); q.index = g.index; q.attributes.position = g.attributes.position; q.attributes.normal = g.attributes.normal; var a = new Float32Array(l.length * 4), b = new Float32Array(l.length * 4), c = new Float32Array(l.length * 4), bb = new THREE.Box3(), v = new THREE.Vector3(); l.forEach(function (s, i) { a.set([s[0], s[1], s[2], s[7]], i * 4); b.set([s[3], s[4], s[5], s[6]], i * 4); c.set([s[8], s[9], 0, 0], i * 4); bb.expandByPoint(v.set(s[0], s[1] + s[6] / 2, s[2])); bb.expandByPoint(v.set(s[0], s[1] - s[6] / 2, s[2])); });
      q.setAttribute('s1', new THREE.InstancedBufferAttribute(a, 4)); q.setAttribute('s2', new THREE.InstancedBufferAttribute(b, 4)); q.setAttribute('s3', new THREE.InstancedBufferAttribute(c, 4)); q.instanceCount = l.length; bb.expandByScalar(12); q.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); q.boundingBox = bb; var me = new THREE.Mesh(q, m); me.matrixAutoUpdate = false; me.userData.stat = 1; me.raycast = function () { }; sc.add(me); });
    var F = C.signFrames, fm = new THREE.MeshStandardMaterial({ color: 0x14151b, roughness: 0.5, metalness: 0.6 }), fc = {}; F.forEach(function (f) { var k = Math.floor(f[0] / 240) + ':' + Math.floor(f[2] / 240); (fc[k] = fc[k] || []).push(f); });
    Object.keys(fc).forEach(function (key) { var l = fc[key], im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), fm, l.length), M = new THREE.Matrix4(), bb = new THREE.Box3(), v = new THREE.Vector3(); l.forEach(function (f, i) { M.makeScale(f[3], f[4], f[5]); M.setPosition(f[0], f[1], f[2]); im.setMatrixAt(i, M); bb.expandByPoint(v.set(f[0], f[1], f[2])); }); bb.expandByScalar(16); im.geometry.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); im.castShadow = false; im.userData.stat = 1; sc.add(im); });
    C.signCount = n;
    C.signList = C.signFrames = L = F = ch = fc = null;   // 100,000 signs: they are on the card now
  };
})();
