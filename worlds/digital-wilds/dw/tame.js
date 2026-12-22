/* =====================================================================================
   DIGITAL WILDS · tame.js — HEARTHBOND: earning a wild animal's trust, one offering at a time.

   Walk up calmly (weapon sheathed, not sprinting, not riding, not right after hurting its kin)
   and the animal stops to watch you. Hold G inside its comfort distance to offer food it eats
   (DW.forage, if present; otherwise a slow, empty-handed calming gesture). Trust fills over
   several offerings: predators are harder, the wounded and the young are easier. Sprinting at
   it or attacking it or its group breaks trust: prey bolts, predators charge.

   At full trust it becomes one of your HEARTHKIN (ecosystem E.adopt): follows in a loose
   formation (keeps up with the Skiprunner), grazes when you stop, joins fights against what
   you attack (bites / kicks through the same E.damage / mon.damage path the hunter uses),
   retreats when hurt, faints (never dies) and gets back up. Max 2 out (1 on the low tier).
   Tap T to cycle orders follow / stay / hold back, hold T to send the newest one home. N renames. Saved in localStorage
   'oasis.dw.tame.v1' and restored beside the hunter after reload or travel.

   DWDBG.tame = { list(), forceTame(animalOrNearest), order(o), release(i), rename(i, name), companions }
   ===================================================================================== */
(function () {
  'use strict';
  var DW = window.DW, KEY = 'oasis.dw.tame.v1';
  var NAMES = ['Ember', 'Tussock', 'Sorrel', 'Flint', 'Thistle', 'Brindle', 'Juniper', 'Cinder', 'Bramble', 'Wick', 'Sedge', 'Rook', 'Pell', 'Fennel', 'Quill', 'Burr', 'Nettle', 'Odo', 'Tamsin', 'Hazel', 'Pip', 'Marram', 'Clove', 'Dusk'];
  var FOODN = { plant: 'greens', berry: 'berries', meat: 'meat', honey: 'honey', fish: 'fish' };
  var ORD = ['follow', 'stay', 'back'], ORDN = { follow: 'FOLLOW', stay: 'STAY', back: 'HOLD BACK' };
  var HP0 = 1000;   // a hearthkin's ecosystem hp is a buffer; its real health lives in comp.hp

  function damp(a, b, l, dt) { return b + (a - b) * Math.exp(-l * dt); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hd(a, p) { return Math.hypot(a.x - p.x, a.z - p.z); }

  var T = { comps: [], order: 'follow', t: 0, cand: null, hold: 0, cool: 0, eat: 0, scanT: 0, tgtT: 0, saveT: 0, lh: null, loaded: false, ready: false, nameI: 0, lastHP: null, hs: 0, dom: {} };
  var E, H, BIRD, MON, CTX, origDamage, origMonDamage, inStrike = false;

  /* ---------------------------------------------------------------- who can be bonded */
  function eligible(a) {
    if (!a || !a.alive || a.tamed || a.mon || a.under || !a.sp) return false;
    var sp = a.sp;
    if (sp.tame === false) return false;
    if (sp.role === 'monster' || sp.role === 'titan' || sp.role === 'swarm' || sp.plan === 'special' || sp.apex || sp.id === 'vharkhal') return false;
    if (sp.tame === true) return true;
    if (sp.role !== 'herd' && sp.role !== 'solo' && sp.role !== 'pack') return false;
    if (sp.flies || sp.plan === 'flyer' || sp.plan === 'fish') return false;
    return (sp.size || 1) <= 1.6 && a.scale <= 1.8;
  }
  function young(a) { return a.scale < (a.sp.size || 1) * 0.93; }
  function hurt(a) { return a.hp < a.maxHp * 0.6; }
  function gainOf(a) {
    var sp = a.sp, t = sp.temper, g = t === 'docile' ? 0.34 : t === 'skittish' ? 0.27 : t === 'territorial' ? 0.21 : 0.16;
    if (sp.role === 'pack' || (sp.dmg || 0) >= 12) g *= 0.8;
    if (hurt(a)) g *= 1.6; if (young(a)) g *= 1.4;
    return g;
  }
  function foodsFor(sp) {
    var d = String(sp.diet || '').toLowerCase(), k = [];
    if (/fish/.test(d)) k.push('fish');
    if (/meat|prey|flesh|carrion|anything|hunt|kill|egg|grub|insect|bone|marrow/.test(d) || sp.role === 'pack') k.push('meat');
    if (/berr|fruit/.test(d)) k.push('berry');
    if (/honey|nectar|sap/.test(d)) k.push('honey');
    if (/grass|shoot|bark|lea[fv]|root|plant|flower|moss|fung|lichen|seed|reed|alga|tuber|bulb|weed|salt|mineral/.test(d) || !k.length) k.push('plant');
    if (k.indexOf('plant') >= 0 && k.indexOf('berry') < 0) k.push('berry');
    return k;
  }
  function forage() { var F = DW.forage; return F && typeof F.has === 'function' && typeof F.take === 'function' ? F : null; }
  function foodHave(sp) { var F = forage(); if (!F) return null; var k = foodsFor(sp); for (var i = 0; i < k.length; i++) { try { if (F.has(k[i])) return k[i]; } catch (e) { } } return null; }
  function maxOut() { var tier = CTX && CTX.stage && CTX.stage.tier; return tier === 'low' ? 1 : 2; }

  /* ---------------------------------------------------------------- UI */
  var CSS = '#dwt-meter{position:fixed;left:0;top:0;z-index:22;pointer-events:none;transform:translate(-50%,-100%);text-align:center;font-family:"Space Grotesk",system-ui,sans-serif;color:#f6efe6;opacity:0;transition:opacity .35s;white-space:nowrap}' +
    '#dwt-meter.on{opacity:1}#dwt-meter>div.wrap{padding:4px 11px 6px;border-radius:9px;background:linear-gradient(180deg,rgba(24,16,10,.62),rgba(24,16,10,.42));border:1px solid rgba(255,200,140,.22);box-shadow:0 4px 18px rgba(0,0,0,.35)}#dwt-meter:after{content:"";display:block;width:0;height:0;margin:0 auto;border:5px solid transparent;border-top-color:rgba(24,16,10,.5)}#dwt-meter b{display:block;font:700 11px "Space Grotesk",system-ui,sans-serif;letter-spacing:.22em;color:#ffe2bf;text-shadow:0 1px 6px #000,0 0 10px rgba(255,170,90,.35)}' +
    '#dwt-meter small{display:block;font-size:10px;letter-spacing:.08em;color:rgba(255,255,255,.72);text-shadow:0 1px 5px #000;margin-top:1px}' +
    '#dwt-meter .bar{width:118px;height:6px;margin:4px auto 0;border-radius:4px;background:rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.18);overflow:hidden;position:relative}' +
    '#dwt-meter .bar i{position:absolute;inset:0;transform-origin:left;transform:scaleX(0);background:linear-gradient(90deg,#d9a35a,#ffd38a 70%,#fff1c8);box-shadow:0 0 10px rgba(255,200,120,.7);transition:transform .3s}' +
    '#dwt-meter .bar u{position:absolute;inset:0;transform-origin:left;transform:scaleX(0);background:rgba(255,255,255,.35)}' +
    '#dwt-meter.spook .bar i{background:linear-gradient(90deg,#ff3a2a,#ff8a3a)}' +
    '#dwt-prompt{position:fixed;left:50%;bottom:calc(21% - 2px);transform:translate(-50%,6px);z-index:22;pointer-events:none;font:600 13px "Space Grotesk",system-ui,sans-serif;letter-spacing:.04em;color:#f6efe6;padding:7px 14px;border-radius:8px;background:rgba(20,14,10,.62);border:1px solid rgba(255,200,140,.25);text-shadow:0 1px 4px #000;opacity:0;transition:opacity .25s,transform .25s;white-space:nowrap}' +
    '#dwt-prompt.on{opacity:1;transform:translate(-50%,0)}#dwt-prompt kbd{display:inline-block;min-width:16px;padding:0 5px;margin-right:4px;border-radius:4px;background:rgba(255,200,140,.18);border:1px solid rgba(255,200,140,.55);font:700 11px "Space Grotesk",system-ui,sans-serif;color:#ffd9a8;text-align:center}' +
    '#dwt-panel{position:fixed;right:24px;bottom:150px;z-index:21;pointer-events:none;min-width:190px;font-family:"Space Grotesk",system-ui,sans-serif;color:#f6efe6;display:none}' +
    '#dwt-panel.on{display:block}#dwt-panel .hd{font:700 10px "Space Grotesk",system-ui,sans-serif;letter-spacing:.3em;color:#ffcf9a;text-shadow:0 0 10px rgba(255,150,80,.4);text-align:right;margin-bottom:4px}' +
    '#dwt-panel .hd em{font-style:normal;letter-spacing:.12em;color:rgba(255,255,255,.55);margin-left:6px}' +
    '#dwt-panel .c{padding:5px 9px 6px;margin-top:4px;border-radius:7px;background:linear-gradient(90deg,rgba(20,14,10,.15),rgba(20,14,10,.6));border-right:2px solid rgba(255,190,120,.6)}' +
    '#dwt-panel .c .n{display:flex;justify-content:space-between;align-items:baseline;gap:10px}#dwt-panel .c b{font:700 12px "Space Grotesk",system-ui,sans-serif;letter-spacing:.08em;color:#fff1de;text-shadow:0 1px 4px #000}' +
    '#dwt-panel .c span{font:600 9px "Space Grotesk",system-ui,sans-serif;letter-spacing:.16em;padding:1px 6px;border-radius:99px;border:1px solid rgba(255,200,140,.45);color:#ffd9a8}' +
    '#dwt-panel .c span.down{border-color:rgba(160,170,255,.6);color:#c8d0ff}#dwt-panel .c span.hurt{border-color:rgba(255,120,80,.7);color:#ffb090}' +
    '#dwt-panel .c small{display:block;font-size:10px;color:rgba(255,255,255,.6);text-shadow:0 1px 4px #000;margin:1px 0 3px}' +
    '#dwt-panel .c .hp{height:4px;border-radius:3px;background:rgba(0,0,0,.45);overflow:hidden;position:relative}#dwt-panel .c .hp i{position:absolute;inset:0;transform-origin:left;background:linear-gradient(90deg,#5ad08a,#b8ffb0);transition:transform .3s}' +
    '#dwt-panel .c.low .hp i{background:linear-gradient(90deg,#ff5a3a,#ffb070)}' +
    '.dwt-tag{position:fixed;left:0;top:0;z-index:20;pointer-events:none;transform:translate(-50%,-100%);text-align:center;opacity:0;transition:opacity .3s;white-space:nowrap;font-family:"Space Grotesk",system-ui,sans-serif}' +
    '.dwt-tag.on{opacity:.92}.dwt-tag.far{opacity:.55}.dwt-tag b{display:block;font:700 10px "Space Grotesk",system-ui,sans-serif;letter-spacing:.16em;color:#ffe2bf;text-shadow:0 1px 4px #000,0 0 8px rgba(255,160,80,.45)}' +
    '.dwt-tag b:before{content:"";display:inline-block;width:5px;height:5px;margin:0 5px 1px 0;transform:rotate(45deg);background:#ffc27a;box-shadow:0 0 6px rgba(255,180,90,.9)}' +
    '.dwt-tag i{display:block;width:42px;height:3px;margin:3px auto 0;border-radius:2px;background:rgba(0,0,0,.5);overflow:hidden;position:relative}.dwt-tag u{position:absolute;inset:0;transform-origin:left;background:#8fe0a0}' +
    '.dwt-tag.low u{background:#ff7a4a}.dwt-tag.down b{color:#c8d0ff}.dwt-tag.down u{background:#8890c0}' +
    '#dwt-name{position:fixed;inset:0;z-index:75;display:none;align-items:center;justify-content:center;background:rgba(8,6,6,.55);font-family:"Space Grotesk",system-ui,sans-serif;color:#f3ebe0}' +
    '#dwt-name.on{display:flex}#dwt-name .box{padding:20px 24px;border-radius:12px;background:rgba(30,22,16,.92);border:1px solid rgba(255,190,120,.35);box-shadow:0 20px 60px rgba(0,0,0,.6);min-width:300px}' +
    '#dwt-name h3{margin:0 0 2px;font:700 12px "Space Grotesk",system-ui,sans-serif;letter-spacing:.3em;color:#ffcf9a}#dwt-name p{margin:0 0 12px;font-size:12px;color:rgba(255,255,255,.65)}' +
    '#dwt-name input{width:100%;box-sizing:border-box;padding:8px 10px;border-radius:7px;border:1px solid rgba(255,200,140,.4);background:rgba(0,0,0,.35);color:#fff;font:600 15px "Space Grotesk",system-ui,sans-serif;outline:none}' +
    '#dwt-name .row{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}#dwt-name button{pointer-events:auto;cursor:pointer;padding:6px 14px;border-radius:7px;border:1px solid rgba(255,200,140,.45);background:rgba(255,170,90,.16);color:#ffe2bf;font:600 12px "Space Grotesk",system-ui,sans-serif;letter-spacing:.1em}';
  function buildUI() {
    var st = document.createElement('style'); st.id = 'dwt-css'; st.textContent = CSS; document.head.appendChild(st);
    var m = document.createElement('div'); m.id = 'dwt-meter'; m.innerHTML = '<div class="wrap"><b></b><small></small><div class="bar"><u></u><i></i></div></div>'; document.body.appendChild(m);
    var p = document.createElement('div'); p.id = 'dwt-prompt'; document.body.appendChild(p);
    var pn = document.createElement('div'); pn.id = 'dwt-panel'; document.body.appendChild(pn);
    var nm = document.createElement('div'); nm.id = 'dwt-name'; nm.innerHTML = '<div class="box"><h3>NAME YOUR HEARTHKIN</h3><p></p><input maxlength="16" spellcheck="false"><div class="row"><button data-k="keep">KEEP</button><button data-k="ok">NAME IT</button></div></div>'; document.body.appendChild(nm);
    T.dom = { meter: m, mName: m.querySelector('b'), mSub: m.querySelector('small'), mBar: m.querySelector('.bar i'), mHold: m.querySelector('.bar u'), prompt: p, panel: pn, name: nm, nIn: nm.querySelector('input'), nP: nm.querySelector('p') };
    nm.addEventListener('click', function (e) { var k = e.target && e.target.getAttribute && e.target.getAttribute('data-k'); if (k) closeName(k === 'ok'); });
    T.dom.nIn.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') closeName(true); else if (e.key === 'Escape') { e.preventDefault(); closeName(false); } });
  }
  var lastPrompt = null;
  function prompt(html) { if (html === lastPrompt) return; lastPrompt = html; var p = T.dom.prompt; if (html) { p.innerHTML = html; p.classList.add('on'); } else p.classList.remove('on'); }
  function toast(html) { try { if (DW.toast) return DW.toast(html, 'good'); CTX.hud.toast(html); } catch (e) { } }
  function chime(up) { try { var A = OASIS.Kit.audio; A.tone(up ? 660 : 520, 0.25, { type: 'triangle', vol: 0.05 }); A.tone(up ? 990 : 700, 0.35, { type: 'triangle', vol: 0.045, delay: 0.12 }); if (up) A.tone(1320, 0.5, { type: 'sine', vol: 0.04, delay: 0.26 }); } catch (e) { } }
  var pv = null;
  function meterAt(a, show) {
    var m = T.dom.meter; if (!show || !a || !CTX || !CTX.camera) { m.classList.remove('on'); return; }
    pv = pv || new THREE.Vector3();
    pv.set(a.pos.x, a.pos.y + ((a.b && a.b.lockY) || 1) * a.scale * 1.15 + 0.7, a.pos.z).project(CTX.camera);
    if (pv.z > 1 || Math.abs(pv.x) > 1.6) { m.classList.remove('on'); return; }
    pv.x = clamp(pv.x, -0.8, 0.8); pv.y = clamp(pv.y, -0.5, 0.7);   // up close to a big animal the head leaves the frame: pin the meter to the edge instead of hiding it
    m.style.left = ((pv.x * 0.5 + 0.5) * innerWidth).toFixed(1) + 'px'; m.style.top = ((-pv.y * 0.5 + 0.5) * innerHeight).toFixed(1) + 'px';
    m.classList.add('on');
  }
  var panelKey = '';
  function drawPanel() {
    var cs = T.comps, pn = T.dom.panel;
    if (!cs.length) { if (panelKey !== '0') { panelKey = '0'; pn.classList.remove('on'); } return; }
    var key = T.order + '|' + cs.map(function (c) { return c.name + c.sp.id + Math.round(c.hp / c.maxHp * 40) + (c.down > 0 ? 'd' : '') + (c.fight ? 'f' : '') + (c.retreat ? 'r' : ''); }).join(',');
    if (key === panelKey) return; panelKey = key;
    var h = '<div class="hd">HEARTHKIN<em><kbd style="font:inherit">T</kbd> ' + ORDN[T.order] + '</em></div>';
    cs.forEach(function (c) {
      var f = clamp(c.hp / c.maxHp, 0, 1), tag = c.down > 0 ? '<span class="down">FAINTED</span>' : c.retreat ? '<span class="hurt">HURT</span>' : c.fight ? '<span class="hurt">FIGHTING</span>' : '<span>' + ORDN[T.order] + '</span>';
      h += '<div class="c' + (f < 0.3 ? ' low' : '') + '"><div class="n"><b>' + esc(c.name) + '</b>' + tag + '</div><small>' + esc(c.sp.name) + '</small><div class="hp"><i style="transform:scaleX(' + f.toFixed(3) + ')"></i></div></div>';
    });
    pn.innerHTML = h; pn.classList.add('on');
  }
  /* small hearth-mark name tags over your hearthkin, so they read apart from the wild herd */
  var tagEls = [];
  function drawTags(ui) {
    for (var i = 0; i < Math.max(tagEls.length, T.comps.length); i++) {
      var c = T.comps[i], el = tagEls[i];
      if (!el) { el = tagEls[i] = document.createElement('div'); el.className = 'dwt-tag'; el.innerHTML = '<b></b><i><u></u></i>'; document.body.appendChild(el); el._n = el.querySelector('b'); el._h = el.querySelector('u'); }
      var a = c && c.a, show = !!(a && !ui && CTX && CTX.camera);
      if (show) {
        var d = hd(a.pos, H.pos); pv = pv || new THREE.Vector3();
        pv.set(a.pos.x, a.pos.y + ((a.b && a.b.lockY) || 1) * a.scale * 1.15 + 0.45, a.pos.z).project(CTX.camera);
        show = d < 45 && pv.z < 1 && Math.abs(pv.x) < 1.05 && Math.abs(pv.y) < 1.05;
        if (show) {
          if (el._k !== c.name) { el._k = c.name; el._n.textContent = c.name; }
          var f = clamp(c.hp / c.maxHp, 0, 1); el._h.style.transform = 'scaleX(' + f.toFixed(2) + ')';
          el.className = 'dwt-tag on' + (c.down > 0 ? ' down' : f < 0.3 ? ' low' : '') + (d > 25 ? ' far' : '');
          el.style.left = ((pv.x * 0.5 + 0.5) * innerWidth).toFixed(1) + 'px'; el.style.top = ((-pv.y * 0.5 + 0.5) * innerHeight).toFixed(1) + 'px';
        }
      }
      if (!show && el.className !== 'dwt-tag') el.className = 'dwt-tag';
    }
  }
  var renaming = null;
  function openName(c) {
    if (!c || !CTX || CTX.uiMode) return;
    renaming = c; T.dom.nP.textContent = 'Your ' + c.sp.name + ' answers to:'; T.dom.nIn.value = c.name; T.dom.name.classList.add('on');
    try { CTX.setUI(true); } catch (e) { }
    setTimeout(function () { T.dom.nIn.focus(); T.dom.nIn.select(); }, 30);
  }
  function closeName(ok) {
    if (!renaming) return;
    var v = T.dom.nIn.value.replace(/[<>]/g, '').trim().slice(0, 16);
    if (ok && v) { renaming.name = v; save(); toast('Your ' + esc(renaming.sp.name) + ' is now <b>' + esc(v) + '</b>'); }
    renaming = null; T.dom.name.classList.remove('on'); T.dom.nIn.blur(); panelKey = '';
    try { CTX.setUI(false); } catch (e) { }
  }

  /* ---------------------------------------------------------------- the wild animal you are approaching */
  function calmCtrl(a, dt) {
    if (T.cand !== a || a.tamed) { a.ctrl = null; return false; }
    var dx = H.pos.x - a.pos.x, dz = H.pos.z - a.pos.z, d = Math.hypot(dx, dz), tr = a._trust || 0;
    a.state = 'idle'; a.want = 0; a.turnRate = 2.5; a.faceY = Math.atan2(dx, dz);
    var comfort = Math.min(a.radius + 1.6 + (1 - tr) * 2.2, offerDist(a) - 1.2);   // shies back a step while trust is low, never out of reach of an offering
    if (d < comfort && tr < 0.6) { a.faceY = Math.atan2(-dx, -dz); a.want = a.sp.walk * 1.3; }
    var eating = T.eat > 0;
    a.look = damp(a.look, eating ? 1 : (d < 10 ? -0.25 : 0.1), 3, dt);
    a.jaw = eating ? Math.abs(Math.sin(a.st * 7)) * 0.55 : 0;
    return true;
  }
  function dropCand() { var a = T.cand; if (a && !a.tamed && a.ctrl === calmCtrl) a.ctrl = null; T.cand = null; T.hold = 0; }
  function spook(a, why) {
    if (!a || a.tamed) return;
    var noticed = why === 'hit' || (a._trust || 0) > 0.01 || hd(a.pos, H.pos) < offerDist(a) + 6;   // only animals the player was actually courting react
    if (T.cand === a) dropCand();
    if (!noticed) { a._spook = T.t + 4; return; }   // just passing by at a run: the wild AI handles it
    a._trust = Math.max(0, (a._trust || 0) - 0.35); a._spook = T.t + 20; if (a.group) a.group._tameHurtT = T.t;
    var sp = a.sp, mean = sp.temper === 'aggressive' || (sp.temper === 'territorial' && a.hp > a.maxHp * 0.4);
    if (mean && why !== 'quiet') { a.state = 'chase'; a.st = 0; a.angry = 6; }
    else if (a.group) { a.group.panic = 8; if (a.group.threat) a.group.threat.copy(H.pos); a.state = 'flee'; a.st = 0; }
    if (why === 'sprint') toast('The ' + esc(sp.name) + ' ' + (mean ? 'charges' : 'bolts') + ': you came in too fast');
    else if (why === 'hit') toast('The ' + esc(sp.name) + '\'s trust is broken');
  }
  function offerDist(a) { return 3.4 + a.radius * 1.6; }
  function scanCandidate() {
    if (H.riding || H.drawn || H.sprinting || H.state !== 'move' || T.hs > 7) return null;
    var fx = -Math.sin(DWDBG.cam ? DWDBG.cam.yaw : H.yaw), fz = -Math.cos(DWDBG.cam ? DWDBG.cam.yaw : H.yaw);
    var best = null, bs = 1e9;
    for (var i = 0; i < E.animals.length; i++) {
      var a = E.animals[i]; if (!eligible(a) || (a._spook || 0) > T.t || (a.group && a.group._tameHurtT && T.t - a.group._tameHurtT < 30)) continue;
      if (a.state === 'chase' || a.state === 'chase2' || a.state === 'feed') continue;
      var dx = a.pos.x - H.pos.x, dz = a.pos.z - H.pos.z, d = Math.hypot(dx, dz); if (d > 22) continue;
      var dot = (dx * fx + dz * fz) / (d || 1); if (dot < 0.55 && d > 8) continue;
      var s = d * (2 - dot); if (s < bs) { bs = s; best = a; }
    }
    return best;
  }
  function tickBond(dt, inp, ui) {
    var a = T.cand, calm = !H.riding && !H.sprinting && H.state !== 'dead';
    if (a && (!a.alive || a.tamed || hd(a.pos, H.pos) > 36 || H.state === 'dead')) { dropCand(); a = null; }
    if (a && !calm && hd(a.pos, H.pos) < 20) { spook(a, H.riding ? 'quiet' : 'sprint'); a = null; }
    if (a && H.drawn && hd(a.pos, H.pos) > offerDist(a) + 2) { dropCand(); a = null; }
    if (a) { T.candT = (hd(a.pos, H.pos) > offerDist(a) + 9 && !(a._trust > 0)) ? (T.candT || 0) + dt : 0; if (T.candT > 12) { a._spook = T.t + 25; dropCand(); a = null; T.candT = 0; } }   // ignored it: it goes back to grazing
    T.scanT -= dt;
    if (!a && T.scanT <= 0 && !ui) { T.scanT = 0.3; var c = scanCandidate(); if (c) { T.cand = a = c; c.ctrl = calmCtrl; c._trust = c._trust || 0; T.hold = 0; } }
    var rdt = T.rdt || dt; T.cool = Math.max(0, T.cool - rdt); T.eat = Math.max(0, T.eat - rdt);
    if (!a || ui) { meterAt(null); if (!ui) prompt(null); return; }
    var d = hd(a.pos, H.pos), sp = a.sp, tr = a._trust || 0, full = T.comps.length >= maxOut();
    var food = foodHave(sp), F = forage(), kinds = foodsFor(sp);
    var tags = []; if (young(a)) tags.push('young'); if (hurt(a)) tags.push('wounded'); if (sp.role === 'pack' || sp.temper === 'aggressive') tags.push('wary predator');
    T.dom.mName.textContent = sp.name.toUpperCase();
    T.dom.meter.classList.toggle('spook', false);
    T.dom.mBar.style.transform = 'scaleX(' + clamp(tr, 0, 1).toFixed(3) + ')';
    T.dom.mHold.style.transform = 'scaleX(' + clamp(T.hold / 1.1, 0, 1).toFixed(3) + ')';
    var p = null, sub;
    if (full) { sub = 'Trust ' + Math.round(tr * 100) + '%'; p = 'Your Hearthkin are at their limit (' + maxOut() + ') · hold <kbd>T</kbd> to send one back to the wild'; }
    else if (d > offerDist(a)) { sub = (tags.length ? tags.join(' · ') + ' · ' : '') + 'trust ' + Math.round(tr * 100) + '%'; p = d < offerDist(a) + 9 ? 'Walk up calmly · the ' + esc(sp.name) + ' is watching you' : null; }
    else if (T.cool > 0 || T.eat > 0) { sub = T.eat > 0 ? 'eating…' : 'trust ' + Math.round(tr * 100) + '%'; p = T.eat > 0 ? 'Let it eat' : 'Wait a moment before the next offering'; }
    else {
      sub = 'trust ' + Math.round(tr * 100) + '%' + (tags.length ? ' · ' + tags.join(' · ') : '');
      p = F && !food ? '<kbd>G</kbd> Hold out an open hand (it eats ' + kinds.map(function (k) { return FOODN[k]; }).slice(0, 2).join(' or ') + ': you carry none)' : '<kbd>G</kbd> Hold to offer ' + (food ? FOODN[food] : FOODN[kinds[0]]) + ' to the ' + esc(sp.name);
      if ((inp && inp.down('KeyG') || T.autoHold) && T.hs < 3.6) {
        T.hold += rdt;
        if (T.hold >= 1.1) { T.hold = 0; offer(a, food, F); }
      } else T.hold = Math.max(0, T.hold - rdt * 2);
    }
    T.dom.mSub.textContent = sub;
    meterAt(a, true); prompt(p);
  }
  function mouthPos(a) { var cs = E.cols(a); for (var i = 0; i < cs.length; i++) if (cs[i].part === 'head') return cs[i].wp; return a.pos; }
  function offer(a, food, F) {
    var g = gainOf(a), took = false;
    if (food && F) { try { took = !!F.take(food); } catch (e) { took = false; } }
    if (!took) g *= F ? 0.6 : 0.75;   // empty-handed: slower (real food is roughly twice as persuasive)
    try { if (DW.progress && DW.progress.perk && DW.progress.perk('hearth-friend')) g *= 1.15; } catch (e) { }   // Hunter Rank perk (progress.js)
    a._trust = clamp((a._trust || 0) + g, 0, 1);
    T.eat = took ? 2.2 : 1.2; T.cool = took ? 0.6 : (F ? 3 : 2.5);
    try { DW.fx.burst(took ? 'feed' : 'calm', mouthPos(a), { scale: Math.max(0.6, Math.min(1.6, a.scale)) }); } catch (e) { }
    chime(false);
    if (a._trust >= 1) bond(a);
  }

  /* ---------------------------------------------------------------- hearthkin */
  function nextName() {
    var used = {}; T.comps.forEach(function (c) { used[c.name] = 1; });
    for (var i = 0; i < NAMES.length; i++) { var n = NAMES[(T.nameI + i) % NAMES.length]; if (!used[n]) { T.nameI = (T.nameI + i + 1) % NAMES.length; return n; } }
    return 'Kin ' + (T.comps.length + 1);
  }
  function makeComp(a, data) {
    var sp = a.sp, maxHp = Math.max(40, (sp.hp || 40) * 1.4);
    var c = { a: a, sp: sp, name: (data && data.name) || nextName(), maxHp: maxHp, hp: maxHp * (data && data.hp != null ? clamp(data.hp, 0.2, 1) : clamp(a.hp / a.maxHp + 0.3, 0.4, 1)), down: 0, atkT: 0.8, hurtT: 1.5, lunge: 0, target: null, fight: false, retreat: false, slot: 0, stay: null, idleT: 0, uid: (data && data.uid) || ('k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)) };
    a.ctrl = null; E.adopt(a, compCtrl); a.hp = a.maxHp = HP0; a._comp = c; a._trust = 1;
    T.comps.push(c); T.comps.forEach(function (o, i) { o.slot = i; });
    return c;
  }
  function bond(a) {
    if (T.comps.length >= maxOut()) return null;
    if (T.cand === a) T.cand = null;
    T.scanT = 6; prompt(null);   // a moment to enjoy it before the next wild animal is courted
    var c = makeComp(a);
    chime(true); try { CTX.shake = Math.max(CTX.shake || 0, 0.12); } catch (e) { }
    try { DW.fx.burst('bond', mouthPos(a), { scale: Math.max(0.8, Math.min(2, a.scale * 1.2)) }); } catch (e) { }   // fx.js dedupes against its own 'tamed' burst
    toast('<b>Hearthbond</b> · the ' + esc(c.sp.name) + ' trusts you. Its name is <b>' + esc(c.name) + '</b> · <kbd>N</kbd> rename · <kbd>T</kbd> orders');
    save(); panelKey = '';
    return c;
  }
  function release(i) {
    var c = T.comps[i == null ? T.comps.length - 1 : i]; if (!c) return false;
    T.comps.splice(T.comps.indexOf(c), 1); T.comps.forEach(function (o, k) { o.slot = k; });
    if (c.a) { c.a.hp = c.a.maxHp = c.sp.hp || 30; c.a.roll = 0; c.a._comp = null; c.a._spook = T.t + 60; E.release(c.a); }
    toast(esc(c.name) + ' returns to the wild'); save(); panelKey = '';
    return true;
  }
  function hurtComp(c, n) {
    if (c.down > 0 || n <= 0) return;
    c.hp -= n; if (c.a) c.a.flash = 1;
    if (c.hp <= 0) { c.hp = 0; c.down = 30; c.target = null; c.fight = false; toast('<b>' + esc(c.name) + '</b> fainted · it will come round soon'); save(); }
  }
  function nearCol(cols, p) { var best = null, bd = 1e9; for (var i = 0; i < cols.length; i++) { var c = cols[i]; if (c.on === false) continue; var d = c.wp.distanceTo(p); if (d < bd) { bd = d; best = c; } } return best; }
  function tgtPos(t) { return t.pos; }
  function tgtRadius(t) { return t === MON ? 4.5 : (t.radius || 1); }
  function tgtAlive(t) { return t && t.alive && !t.tamed && !t.dormant; }
  function strike(c, t) {
    var a = c.a, sp = c.sp, dmg = clamp((sp.dmg || (sp.hp || 40) * 0.08) * 0.8, 6, 14), hp = new THREE.Vector3(a.pos.x, a.pos.y + 0.8 * a.scale, a.pos.z), r = null, col;
    c.lunge = 0.35;
    inStrike = true;
    try {
      if (t === MON) { col = nearCol(MON.cols || [], hp); if (col) r = origMonDamage.call(MON, { c: col, point: col.wp.clone() }, dmg, 'companion'); }
      else { col = nearCol(E.cols(t), hp); if (col) r = origDamage.call(E, t, { c: col, mon: t, point: col.wp.clone() }, dmg, 'companion', 'none'); }
    } catch (e) { r = null; }
    inStrike = false;
    if (col) { try { var dx = col.wp.x - a.pos.x, dz = col.wp.z - a.pos.z, l = Math.hypot(dx, dz) || 1; DW.fx.burst(t === MON ? 'sparks' : 'hit', col.wp, { scale: 0.6, dir: { x: dx / l, z: dz / l } }); } catch (e) { } }
    try { OASIS.Kit.audio.noise(0.12, { vol: 0.06, freq: 900, slide: 300 }); } catch (e) { }
    return r;
  }
  function pickTarget(c) {
    if (T.order === 'back' || T.order === 'stay' || c.down > 0 || c.retreat) return null;
    var a = c.a, best = null, bs = 1e9;
    function consider(t, pri) { if (!tgtAlive(t) || t === a) return; var dh = hd(t.pos, H.pos); if (dh > 60) return; var s = hd(t.pos, a.pos) - pri; if (s < bs) { bs = s; best = t; } }
    if (T.lh && T.t - T.lh.t < 12) consider(T.lh.a, 1000);
    if (MON && MON.alive && MON.state !== 'roam' && MON.state !== 'sleep' && MON.state !== 'nest' && MON.state !== 'dead' && (MON.wasHit > 0 || hd(MON.pos, H.pos) < 25)) consider(MON, 200);
    for (var i = 0; i < E.animals.length; i++) {
      var o = E.animals[i]; if (!o.alive || o.tamed || o.dormant || o.under) continue;
      if (o.mon) { if ((o.state === 'hunt' || o.state === 'attack') && hd(o.pos, H.pos) < 45) consider(o, 150); continue; }
      var dh = hd(o.pos, H.pos);
      if ((o.state === 'chase' && dh < 22) || (o.state === 'chase2' && o.prey && o.prey._comp) || (o.sp.role === 'pack' && dh < 11 && !o.prey)) consider(o, 100);
    }
    return best;
  }
  function compCtrl(a, dt) {
    var c = a._comp; if (!c || T.comps.indexOf(c) < 0) { a.ctrl = null; return false; }
    if (a.hp < HP0) { var lost = HP0 - a.hp; a.hp = HP0; hurtComp(c, lost * (lost > 200 ? 0.2 : 1)); }
    a.maxHp = HP0; a.prey = null; if (a.state === 'chase' || a.state === 'flee') a.state = 'idle';
    var sp = a.sp;
    if (c.down > 0) {
      c.down -= dt; a.want = 0; a.state = 'rest'; a.roll = damp(a.roll || 0, 1.35, 3, dt); a.look = damp(a.look, 0.6, 3, dt); a.jaw = 0;
      if (c.down <= 0) { c.down = 0; c.hp = c.maxHp * 0.4; toast('<b>' + esc(c.name) + '</b> is back on its feet'); panelKey = ''; }
      return true;
    }
    a.roll = damp(a.roll || 0, 0, 6, dt);
    c.lunge = Math.max(0, c.lunge - dt);
    a.lift = c.lunge > 0 ? Math.sin((0.35 - c.lunge) / 0.35 * Math.PI) * 0.25 * a.scale : damp(a.lift || 0, 0, 10, dt);
    c.retreat = c.hp < c.maxHp * 0.3;
    var t = c.target && tgtAlive(c.target) ? c.target : null; c.fight = !!t;
    if (!t) c.hp = Math.min(c.maxHp, c.hp + c.maxHp * 0.012 * dt);
    a.turnRate = 5;
    if (t) {
      var tp = tgtPos(t), dx = tp.x - a.pos.x, dz = tp.z - a.pos.z, d = Math.hypot(dx, dz), reach = tgtRadius(t) + a.radius + 1.2;
      a.faceY = Math.atan2(dx, dz); a.state = 'chase2'; a.look = damp(a.look, -0.2, 4, dt);
      if (d > reach) { a.want = sp.run * 0.95; a.jaw = 0.3; }
      else {
        a.want = 0; c.atkT -= dt; a.jaw = c.lunge > 0 ? 1 : 0.25;
        if (c.atkT <= 0) { c.atkT = 1.25 + Math.random() * 0.5; strike(c, t); }
      }
      // what it is fighting hits back
      c.hurtT -= dt;
      if (c.hurtT <= 0) {
        c.hurtT = 1.6;
        var att = t === MON ? MON.state === 'attack' : t.mon ? t.state === 'attack' : (t.state === 'chase' || t.state === 'chase2' || t.sp.role === 'pack');
        if (att && d < reach + 3 && Math.random() < 0.45) hurtComp(c, t === MON ? 16 : Math.max(4, (t.sp.dmg || 15) * 0.55));
      }
      c.idleT = 0;
      return true;
    }
    // follow / stay / hold back
    a.state = 'idle';
    var stay = T.order === 'stay' && !c.retreat;
    var ax = stay ? (c.stay || a.pos) : H.pos;
    var slot = 3 + a.radius * 1.6 + c.slot * 1.8 + (T.order === 'back' || c.retreat ? 5 : 0);
    var ox = a.pos.x - ax.x, oz = a.pos.z - ax.z, od = Math.hypot(ox, oz) || 1;
    if (stay) slot = 1.5;
    var gx, gz, crowd = false;
    if (stay) { var ang = Math.atan2(ox, oz); gx = ax.x + Math.sin(ang) * slot; gz = ax.z + Math.cos(ang) * slot; }
    else { var g = followGoal(c, a, ox, oz, slot); gx = g.x; gz = g.z; crowd = g.crowd; }
    var gd = Math.hypot(gx - a.pos.x, gz - a.pos.z);
    if (gd > 1.4 && (od > slot + 1.2 || stay && gd > 2.5 || crowd || (!stay && gd > Math.min(slot * 0.9, 3)))) {
      a.faceY = Math.atan2(gx - a.pos.x, gz - a.pos.z);
      var hs = stay ? 0 : T.hs;
      a.want = od > slot + 9 ? Math.max(sp.run, hs * 1.15) : clamp(Math.max(sp.walk * 1.8, hs), 0, sp.run);
      a.look = damp(a.look, 0.1, 3, dt); a.jaw = 0; c.idleT = 0;
    } else {
      a.want = 0; c.idleT += dt;
      if (!stay && od < slot + 6) a.faceY = c.idleT < 2 ? Math.atan2(H.pos.x - a.pos.x, H.pos.z - a.pos.z) : null;
      var grazing = c.idleT > 3 && ((c.idleT | 0) % 9) < 6;
      a.look = damp(a.look, grazing ? 1 : -0.05, 2, dt); a.jaw = grazing ? Math.abs(Math.sin(a.st * 3)) * 0.3 : 0;
    }
    return true;
  }
  /* the camera's horizontal frame: forward (f) and right (r) unit vectors, plus where the lens really is (after its
     terrain collision pulled it in). Hearthkin keep out of the near part of the view: never between lens and hunter. */
  var CF = { fx: 0, fz: -1, rx: 1, rz: 0, px: 0, pz: 0, ok: false };
  function camFrame() {
    var yaw = null; try { if (window.DWDBG && DWDBG.cam && isFinite(DWDBG.cam.yaw)) yaw = DWDBG.cam.yaw; else if (CTX && CTX.camera) yaw = CTX.camera.rotation.y; } catch (e) { }
    if (yaw == null) yaw = H.yaw || 0;
    CF.fx = -Math.sin(yaw); CF.fz = -Math.cos(yaw); CF.rx = Math.cos(yaw); CF.rz = -Math.sin(yaw);
    var cp = CTX && CTX.camera && CTX.camera.position; CF.ok = !!cp;
    if (cp) { CF.px = cp.x; CF.pz = cp.z; } else { CF.px = H.pos.x - CF.fx * 5.6; CF.pz = H.pos.z - CF.fz * 5.6; }
    return CF;
  }
  /* horizontal half-angle of the view (tan), from the live camera: vertical fov 72 at 16:9 is ~52 deg each side */
  function tanHalf() {
    var cam = CTX && CTX.camera, f = cam && isFinite(cam.fov) ? cam.fov : 72, asp = cam && isFinite(cam.aspect) && cam.aspect > 0 ? cam.aspect : (innerWidth / Math.max(1, innerHeight));
    return clamp(Math.tan(f * Math.PI / 360) * asp, 0.4, 3);
  }
  /* the nearest spot beside / behind the hunter that is just OUTSIDE the near view cone (+margin for the body).
     Depth is measured from where the lens really is, so a camera pulled in by terrain collision is respected. */
  function coneSpot(F, side, m, slot, extra) {
    // a ring around the lens (never right beside it: a head or tail swung inward would fill a corner), at an angle
    // just past the edge of the view (+ a body-width margin and a little for the pitched-down bottom corners)
    var t = tanHalf() * 1.08, hv = Math.max(0.6, (H.pos.x - F.px) * F.fx + (H.pos.z - F.pz) * F.fz);
    var hu = (H.pos.x - F.px) * F.rx + (H.pos.z - F.pz) * F.rz;   // the look-ahead lead puts the hunter a little off the view axis
    var R = Math.max(hv + 0.6, 4.6 + m) + (extra || 0), u = 0, v = 0;
    for (var k = 0; k < 2; k++) {
      var th = Math.min(2.6, Math.atan(t) + Math.atan((m + 0.4) / R));
      v = R * Math.cos(th) - hv; u = side * R * Math.sin(th) - hu;   // camera frame -> offsets from the hunter
      var dh = Math.hypot(u, v); if (dh >= slot) break; R += slot - dh;
    }
    return { u: u, v: v };
  }
  /* follow goal: out of the camera's near view cone, beside / a little behind the hunter (relative to the camera yaw),
     on the side it is already on. A big animal never fills the frame edge or stands between lens and hunter. When the
     hunter has stood still for a while it wanders out into the open in front, far enough to sit small in the shot. */
  function followGoal(c, a, ox, oz, slot) {
    var F = camFrame(), u = ox * F.rx + oz * F.rz, v = ox * F.fx + oz * F.fz;
    var pref = c.slot % 2 ? 1 : -1, side = Math.abs(u) > 0.8 ? (u > 0 ? 1 : -1) : pref;
    if (T.comps.length > 1) side = pref;   // two hearthkin: one each side
    var rad = (a.radius || 1) + 0.9;
    // a side that is water / cliff: use the other one (checked a few times a second, not every frame)
    c.sideT = (c.sideT || 0) - (T.rdt || 0.016);
    if (c.sideT <= 0 || c.sideK !== side) {
      c.sideT = 0.5; c.sideK = side; c.sideFlip = false;
      if (DW.walkable) { var s0 = coneSpot(F, side, rad, slot); if (!DW.walkable(H.pos.x + s0.u * F.rx + s0.v * F.fx, H.pos.z + s0.u * F.rz + s0.v * F.fz)) { var s1 = coneSpot(F, -side, rad, slot); c.sideFlip = DW.walkable(H.pos.x + s1.u * F.rx + s1.v * F.fx, H.pos.z + s1.u * F.rz + s1.v * F.fz); } }
    }
    if (c.sideFlip) side = -side;
    var g = coneSpot(F, side, rad, slot, 0.6 + c.slot * 1.2), gu = g.u, gv = g.v;
    // hunter idle for a while: stroll out ahead to the side, deep enough in the view to read small, and graze there
    if (T.order === 'follow' && !c.retreat && T.idleT > 4) { var t = tanHalf(), hv0 = Math.max(0.6, (H.pos.x - F.px) * F.fx + (H.pos.z - F.pz) * F.fz); gv = 5 + rad + c.slot * 2; gu = side * Math.min(slot + 2.5, (hv0 + gv) * t * 0.55); }
    // is it crowding the lens? (inside the view cone nearer than the hunter's depth, or right at the lens)
    var cdx = a.pos.x - F.px, cdz = a.pos.z - F.pz, cv = cdx * F.fx + cdz * F.fz, cu = cdx * F.rx + cdz * F.rz;
    var hv = (H.pos.x - F.px) * F.fx + (H.pos.z - F.pz) * F.fz, tt = tanHalf();
    var crowd = cv > -rad && cv < hv + rad + 2 && (Math.abs(cu) < Math.max(0, cv) * tt + rad * 0.6 || Math.hypot(cdx, cdz) < rad + 1.5);
    if (crowd) {   // in the near cone: step straight out sideways first (out of the shot), then settle
      var cs = cu > 0.3 ? 1 : cu < -0.3 ? -1 : side, out = Math.max(0, cv) * tt + rad + 0.8, dep = cv;
      var lr = Math.hypot(out, dep), need = rad + 2.6;   // and clear of the lens itself, or it would stay "crowding" forever
      if (lr < need) { var k2 = need / (lr || 1); out *= k2; dep *= k2; }
      var wx = F.px + cs * out * F.rx + dep * F.fx, wz = F.pz + cs * out * F.rz + dep * F.fz;
      return { x: wx, z: wz, crowd: true };
    }
    return { x: H.pos.x + gu * F.rx + gv * F.fx, z: H.pos.z + gu * F.rz + gv * F.fz, crowd: false };
  }
  function placeNear(c, dist, strict) {
    var a = c.a, F = camFrame(), s = c.slot % 2 ? 1 : -1, x, z, ok = false, rad = ((a && a.radius) || 1) + 0.9;
    // just out of frame beside / behind the hunter (it walks into the shot), never at the lens
    var tries = [[s, 0], [-s, 0], [s, 4], [-s, 4], [s, 9], [-s, 9]];
    for (var k = 0; k < tries.length && !ok; k++) {
      var g = coneSpot(F, tries[k][0], rad, dist, tries[k][1]);
      x = H.pos.x + g.u * F.rx + g.v * F.fx; z = H.pos.z + g.u * F.rz + g.v * F.fz;
      ok = !DW.walkable || DW.walkable(x, z);
    }
    if (!ok) { if (strict) return false; x = H.pos.x + s * 3; z = H.pos.z + 3; }   // hunter is in water / on a ledge: wait for dry land
    a.pos.set(x, DW.height(x, z), z); a.speed = 0; a.yaw = Math.atan2(H.pos.x - x, H.pos.z - z);
    return true;
  }
  function tickComps(dt) {
    T.tgtT -= dt; var pick = T.tgtT <= 0; if (pick) T.tgtT = 0.25;
    for (var i = 0; i < T.comps.length; i++) {
      var c = T.comps[i];
      if (c.a && !c.a.alive) { c.a._comp = null; c.a = null; c.down = Math.max(c.down, 30); c.hp = 0; toast('<b>' + esc(c.name) + '</b> was badly hurt and slipped away · it will find you again'); }
      if (!c.a) { c.down -= dt; if (c.down <= 0) respawn(c, c.maxHp * 0.5); continue; }
      var d = hd(c.a.pos, H.pos);
      if ((T.order !== 'stay' && d > 110) || d > 600) { if (!placeNear(c, 10, d < 600)) continue; if (T.order === 'stay') c.stay = c.a.pos.clone(); c.chkD = null; }
      // stuck behind a cliff / shore while following: every 4 s check it actually closed in; if not, it finds its own way round (rejoins beside you)
      else if (T.order !== 'stay' && !c.target && c.down <= 0) {
        c.chkT = (c.chkT || 0) - dt;
        if (c.chkT <= 0) {
          var far = d > 22 + c.slot * 2 && T.hs < 4;   // you have stopped, it is still far off
          if (far && c.chkD != null && d > c.chkD - 3 && placeNear(c, 9, true)) c.chkD = null; else c.chkD = far ? d : null;
          c.chkT = 4;
        }
      } else c.chkD = null;
      if (pick) c.target = pickTarget(c);
    }
  }
  function respawn(c, hp) {
    var a = E.spawnAnimal(c.sp.id, H.pos); if (!a) return;
    var keep = T.comps.indexOf(c); T.comps.splice(keep, 1);
    var nc = makeComp(a, { name: c.name, uid: c.uid, hp: hp / c.maxHp });
    T.comps.splice(T.comps.indexOf(nc), 1); T.comps.splice(keep, 0, nc); T.comps.forEach(function (o, k) { o.slot = k; });
    placeNear(nc, 9); panelKey = '';
  }
  function setOrder(o) {
    if (ORD.indexOf(o) < 0) o = ORD[(ORD.indexOf(T.order) + 1) % ORD.length];
    T.order = o; T.comps.forEach(function (c) { c.stay = c.a ? c.a.pos.clone() : null; c.target = null; });
    if (T.comps.length) toast('Hearthkin: <b>' + ORDN[o] + '</b>' + (o === 'back' ? ' · they keep their distance and stay out of fights' : o === 'stay' ? ' · they wait here' : ''));
    save(); panelKey = '';
    return o;
  }

  /* ---------------------------------------------------------------- save / restore */
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ v: 1, order: T.order, nameI: T.nameI, comps: T.comps.map(function (c) { return { sp: c.sp.id, name: c.name, uid: c.uid, hp: +(c.a ? c.hp / c.maxHp : 0.5).toFixed(3) }; }).concat(T.resting || []) })); } catch (e) { }
  }
  function load() {
    var d = null; try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { d = null; }
    if (!d || !Array.isArray(d.comps)) return;
    if (ORD.indexOf(d.order) >= 0) T.order = d.order; T.nameI = d.nameI | 0;
    T.resting = d.comps.slice(maxOut(), 2).filter(function (s) { return s && s.sp; });   // over the low-tier limit: kept in the save, not lost
    d.comps.slice(0, maxOut()).forEach(function (s, i) {
      var a = E.spawnAnimal(s.sp, H.pos); if (!a) return;
      var c = makeComp(a, { name: s.name, uid: s.uid, hp: Math.max(0.3, s.hp || 0) }); placeNear(c, 6 + i * 2);
      if (T.order === 'stay') c.stay = a.pos.clone();
    });
    panelKey = '';
  }

  /* ---------------------------------------------------------------- per frame (runs right after the ecosystem's own update) */
  function tick(dt, io) {
    if (!dt || dt > 0.5) dt = Math.min(dt || 0.016, 0.1);
    T.t += dt; H = io.hunter || H;
    if (!T.loaded) { T.loaded = true; try { load(); } catch (e) { console.warn('[hearthbond] load', e); } }
    var lp = T.lastHP; if (!lp) lp = T.lastHP = H.pos.clone();
    var jump = hd(lp, H.pos); T.hs = damp(T.hs, jump > 3 ? T.hs : jump / dt, 4, dt); lp.copy(H.pos);   // >3 m in one frame = a teleport / travel, not speed
    T.idleT = T.hs < 0.6 && !H.drawn ? (T.idleT || 0) + dt : 0;   // standing about: hearthkin may stroll out into the shot
    // the kit caps dt at 0.05 s, so on a slow GPU game time runs behind the wall clock: holds and cooldowns use real time
    var now = (window.performance && performance.now()) || Date.now(); T.rdt = T.lastNow ? clamp((now - T.lastNow) / 1000, 0, 0.25) : dt; T.lastNow = now;
    var ui = !!(CTX && (CTX.uiMode || CTX.paused)), inp = io.input;
    if (!ui && inp) {
      // T: tap = cycle orders, hold 1.2 s = send the newest hearthkin back to the wild
      if (inp.down('KeyT') && T.comps.length) { T.tHold = (T.tHold || 0) + dt; if (T.tHold >= 1.2 && !T.tDone) { T.tDone = true; release(); } }
      else { if (T.tHold > 0 && T.tHold < 0.45 && !T.tDone && T.comps.length) setOrder(); T.tHold = 0; T.tDone = false; }
      if (inp.hit('KeyN') && T.comps.length) openName(T.comps[T.comps.length - 1]);
    }
    tickBond(dt, inp, ui);
    tickComps(dt);
    drawPanel(); drawTags(ui);
    T.saveT -= dt; if (T.saveT <= 0) { T.saveT = 10; if (T.comps.length) save(); }
  }

  /* ---------------------------------------------------------------- wiring */
  function hookDamage() {
    origDamage = E.damage;
    E.damage = function (a, hit, base, kind, el) {
      if (a && a.tamed) return null;   // no friendly fire on hearthkin
      if (!inStrike && a) {
        T.lh = { a: a, t: T.t };
        if (a.group) a.group._tameHurtT = T.t;
        if (T.cand && (T.cand === a || (a.group && T.cand.group === a.group))) spook(T.cand, 'hit');
      }
      return origDamage.apply(this, arguments);
    };
    if (MON && typeof MON.damage === 'function') {
      origMonDamage = MON.damage;
      MON.damage = function () { if (!inStrike) T.lh = { a: MON, t: T.t }; return origMonDamage.apply(this, arguments); };
    }
  }
  function init() {
    var D = window.DWDBG; if (!D || !D.eco || !D.hunter || !D.ctx || !D.eco.ctrlHook || T.ready) return !!T.ready;
    E = D.eco; H = D.hunter; BIRD = D.bird; MON = D.mon; CTX = D.ctx; T.ready = true;
    buildUI(); hookDamage();
    var up = E.update;
    E.update = function (dt, io) { var r = up.apply(this, arguments); try { tick(dt, io); } catch (e) { if (!T.errN || T.errN < 3) { T.errN = (T.errN || 0) + 1; console.error('[hearthbond]', e); } } return r; };
    window.addEventListener('beforeunload', function () { if (T.comps.length) save(); });
    D.tame = API;
    return true;
  }
  var API = {
    get companions() { return T.comps; },
    list: function () { return T.comps.map(function (c) { return { name: c.name, species: c.sp.name, id: c.sp.id, hp: Math.round(c.hp) + '/' + Math.round(c.maxHp), down: c.down > 0, fighting: c.fight, order: T.order, dist: c.a && H ? +hd(c.a.pos, H.pos).toFixed(1) : null }; }); },
    forceTame: function (a) {
      if (!E) return 'not ready';
      if (!a || !a.sp) { var best = null, bd = 80; E.animals.forEach(function (o) { if (!eligible(o)) return; var d = hd(o.pos, H.pos); if (d < bd) { bd = d; best = o; } }); a = best; }
      if (!a) return 'no bondable animal within 80 m';
      if (!eligible(a)) return 'cannot bond with ' + (a.sp ? a.sp.name : 'that');
      if (T.comps.length >= maxOut()) return 'at the limit (' + maxOut() + ')';
      var c = bond(a); return c ? c.name + ' the ' + c.sp.name : 'failed';
    },
    order: function (o) { return setOrder(o); },
    release: function (i) { return release(i); },
    rename: function (i, n) { var c = T.comps[i | 0]; if (!c || !n) return false; c.name = String(n).replace(/[<>]/g, '').slice(0, 16); save(); panelKey = ''; return c.name; },
    candidate: function () { var a = T.cand; return a ? { species: a.sp.name, trust: +(a._trust || 0).toFixed(2), dist: +hd(a.pos, H.pos).toFixed(1), offerAt: +offerDist(a).toFixed(1) } : null; },
    eligible: eligible, foodsFor: foodsFor, state: T, max: maxOut
  };
  DW.tame = API;
  if (!init()) { var iv = setInterval(function () { if (init()) clearInterval(iv); }, 250); }
})();
