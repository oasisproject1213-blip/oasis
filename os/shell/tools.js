/* =====================================================================================
   OASIS TOOLBOX · a popup full of genuinely useful tools. Timers, alarms and focus sounds keep
   running when the toolbox (or even the tray) is closed.
   EXPAND: push a tool into TOOLS:
     { id: 'my-tool', name: 'My tool', glyph: '<svg …>', render: function (pane, T) {}, live: function () { return 'text' } }
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var sh = OASIS.shell, doc = document, esc = OASIS.util.esc;
  var st = sh.store();
  function g(p) { return '<svg viewBox="0 0 24 24">' + p + '</svg>'; }
  function copy(text) {
    var done = function () { sh.toast('Copied <b>' + esc(text.length > 40 ? text.slice(0, 40) + '…' : text) + '</b>', { life: 2.2 }); sh.sfx.ok(); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() { var t = doc.createElement('textarea'); t.value = text; doc.body.appendChild(t); t.select(); try { doc.execCommand('copy'); done(); } catch (e) {} t.remove(); }
  }
  function download(url, name) { var a = doc.createElement('a'); a.href = url; a.download = name; doc.body.appendChild(a); a.click(); a.remove(); }
  function stamp() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()); }

  /* =============================================================== STOPWATCH */
  var SW = { run: false, t0: 0, acc: 0, laps: [] };
  function swNow() { return SW.acc + (SW.run ? performance.now() - SW.t0 : 0); }
  var stopwatch = {
    id: 'stopwatch', name: 'Stopwatch', glyph: g('<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V9.5M10 3h4M18.5 6.5l1.3-1.3"/>'),
    live: function () { return SW.run ? sh.fmt(swNow()) : ''; },
    render: function (p) {
      p.innerHTML = '<h3>Stopwatch</h3><div class="o-big-num" data-sw>00:00<small>.00</small></div>' +
        '<div class="o-row c"><button class="o-btn big pri" data-a="go">Start</button><button class="o-btn big" data-a="lap">Lap</button><button class="o-btn big" data-a="reset">Reset</button></div>' +
        '<ul class="o-list o-scroll" data-laps style="max-height:220px"></ul><p class="o-muted" style="margin:0;font-size:12px">Keys: <span class="o-kbd">Space</span> start / stop · <span class="o-kbd">L</span> lap · <span class="o-kbd">R</span> reset</p>';
      var num = p.querySelector('[data-sw]'), go = p.querySelector('[data-a=go]'), laps = p.querySelector('[data-laps]');
      function drawLaps() {
        var best = Infinity, worst = 0; SW.laps.forEach(function (l) { best = Math.min(best, l.d); worst = Math.max(worst, l.d); });
        laps.innerHTML = SW.laps.map(function (l, i) { var c = SW.laps.length > 2 && l.d === best ? 'color:#7dffb2' : SW.laps.length > 2 && l.d === worst ? 'color:#ff8fa3' : ''; return '<li><span>Lap ' + (i + 1) + '</span><span style="' + c + '">' + sh.fmt(l.d, true) + '</span><span class="o-muted">' + sh.fmt(l.t, true) + '</span></li>'; }).reverse().join('');
      }
      function act(a) {
        if (a === 'go') { if (SW.run) { SW.acc += performance.now() - SW.t0; SW.run = false; } else { SW.t0 = performance.now(); SW.run = true; } sh.sfx.tap(); }
        if (a === 'lap' && SW.run) { var t = swNow(), prev = SW.laps.length ? SW.laps[SW.laps.length - 1].t : 0; SW.laps.push({ t: t, d: t - prev }); drawLaps(); sh.sfx.tick(); }
        if (a === 'reset') { SW.run = false; SW.acc = 0; SW.laps = []; drawLaps(); }
        go.textContent = SW.run ? 'Stop' : SW.acc ? 'Resume' : 'Start'; go.classList.toggle('warn', SW.run); go.classList.toggle('pri', !SW.run);
      }
      p.addEventListener('click', function (e) { var b = e.target.closest('[data-a]'); if (b) act(b.dataset.a); });
      drawLaps(); act('');
      this.key = function (e) { if (e.code === 'Space') { act('go'); return true; } if (e.code === 'KeyL') { act('lap'); return true; } if (e.code === 'KeyR') { act('reset'); return true; } };
      this.frame = function () { num.innerHTML = sh.fmt(swNow(), true); };
    }
  };

  /* =============================================================== TIMER + POMODORO (alarm rings even when closed) */
  var TM = st.get('timer', null) || { end: 0, dur: 0, left: 0, label: '', pomo: 0, phase: '' };
  var ringing = 0;
  function saveTM() { st.set('timer', TM); }
  function tmLeft() { return TM.end ? Math.max(0, TM.end - Date.now()) : TM.left; }
  function startTimer(ms, label) { TM.dur = ms; TM.end = Date.now() + ms; TM.left = 0; TM.label = label || ''; saveTM(); sh.sfx.ok(); }
  sh.tickers.push(function () {
    if (TM.end && Date.now() >= TM.end) {
      var label = TM.label || 'Timer';
      TM.end = 0; TM.left = 0; saveTM();
      if (TM.pomo) {   // Pomodoro: 25 focus / 5 break, a long 15 break every 4th
        if (TM.phase === 'focus') { TM.pomo++; TM.phase = 'break'; startTimer((TM.pomo % 4 === 1 && TM.pomo > 1 ? 15 : 5) * 60000, 'Break'); }
        else { TM.phase = 'focus'; startTimer(25 * 60000, 'Focus'); }
      }
      ring(label + ' finished' + (TM.pomo ? ' · next: <b>' + TM.label + '</b>' : ''));
    }
    var l = tmLeft();
    if (ringing) sh.badge('tools', '!', true);
    else sh.badge('tools', TM.end ? sh.fmt(l).replace(/^00:/, '') : '', false);
  });
  function ring(text) {
    ringing = 1; var n = 0; sh.sfx.alarm();
    var iv = setInterval(function () { if (!ringing || ++n > 9) { clearInterval(iv); ringing = 0; return; } sh.sfx.alarm(); }, 2400);
    sh.toast('⏰ ' + text + ' <span class="o-kbd" style="margin-left:6px">click to stop</span>', { alarm: true, life: 20, onClick: function () { ringing = 0; } });
    try { if (doc.hidden && window.Notification && Notification.permission === 'granted') new Notification('OASIS', { body: text.replace(/<[^>]+>/g, '') }); } catch (e) {}
  }
  var timer = {
    id: 'timer', name: 'Timer', glyph: g('<path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9"/>'),
    live: function () { return TM.end ? sh.fmt(tmLeft()) : ''; },
    render: function (p) {
      var C = 2 * Math.PI * 100;
      p.innerHTML = '<h3>Timer</h3><div class="o-ringdial"><svg viewBox="0 0 220 220"><circle class="bg" cx="110" cy="110" r="100"/><circle class="fg" cx="110" cy="110" r="100" stroke-dasharray="' + C + '" stroke-dashoffset="0"/></svg><div class="o-big-num" data-t>00:00</div></div>' +
        '<div class="o-row c" data-presets>' + [1, 3, 5, 10, 15, 25, 45, 60].map(function (m) { return '<button class="o-btn" data-m="' + m + '">' + m + ' min</button>'; }).join('') + '</div>' +
        '<div class="o-row c"><input class="o-in" data-min type="number" min="0" max="999" placeholder="min" style="width:80px"><input class="o-in" data-sec type="number" min="0" max="59" placeholder="sec" style="width:80px"><input class="o-in" data-lbl placeholder="Label (optional)" style="width:170px"><button class="o-btn pri" data-a="custom">Start</button></div>' +
        '<div class="o-row c"><button class="o-btn" data-a="pause">Pause</button><button class="o-btn" data-a="add">+1 min</button><button class="o-btn warn" data-a="cancel">Cancel</button><button class="o-btn holo" data-a="pomo">Pomodoro 25 / 5</button></div>' +
        '<p class="o-muted" style="margin:0;font-size:12px;text-align:center">The alarm rings even if you close the toolbox or enter a world. <a href="#" data-a="notify" style="color:var(--o-acc)">Also notify me in Windows</a></p>';
      var num = p.querySelector('[data-t]'), fg = p.querySelector('.fg'), pauseB = p.querySelector('[data-a=pause]');
      p.addEventListener('click', function (e) {
        var m = e.target.closest('[data-m]'); if (m) { TM.pomo = 0; startTimer(+m.dataset.m * 60000, m.dataset.m + ' min timer'); return; }
        var b = e.target.closest('[data-a]'); if (!b) return; var a = b.dataset.a; e.preventDefault();
        if (a === 'custom') { var ms = ((+p.querySelector('[data-min]').value || 0) * 60 + (+p.querySelector('[data-sec]').value || 0)) * 1000; if (ms > 0) { TM.pomo = 0; startTimer(ms, p.querySelector('[data-lbl]').value.trim() || 'Timer'); } }
        if (a === 'pause') { if (TM.end) { TM.left = tmLeft(); TM.end = 0; } else if (TM.left) { TM.end = Date.now() + TM.left; TM.left = 0; } saveTM(); sh.sfx.tap(); }
        if (a === 'add') { if (TM.end) TM.end += 60000; else if (TM.left) TM.left += 60000; else startTimer(60000, '1 min timer'); TM.dur += 60000; saveTM(); }
        if (a === 'cancel') { TM.end = 0; TM.left = 0; TM.pomo = 0; ringing = 0; saveTM(); sh.badge('tools', ''); }
        if (a === 'pomo') { TM.pomo = 1; TM.phase = 'focus'; startTimer(25 * 60000, 'Focus'); }
        if (a === 'notify' && window.Notification) Notification.requestPermission();
      });
      this.frame = function () {
        var l = tmLeft(); num.innerHTML = sh.fmt(l) + (TM.pomo ? '<small style="display:block;font-size:13px;letter-spacing:.2em">' + (TM.phase === 'focus' ? 'FOCUS #' + TM.pomo : 'BREAK') + '</small>' : '');
        fg.setAttribute('stroke-dashoffset', TM.dur ? C * (1 - l / TM.dur) : 0);
        pauseB.textContent = TM.end ? 'Pause' : TM.left ? 'Resume' : 'Pause';
      };
    }
  };

  /* =============================================================== CALCULATOR (safe parser, no eval) */
  function calcEval(src, deg) {
    var s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, '(pi)').replace(/√/g, 'sqrt');
    var i = 0, tok = [], m;
    var re = /\s*(?:(\d+\.?\d*(?:e[+-]?\d+)?|\.\d+)|([a-z]+)|(\*\*|[+\-*/^%(),!]))/gy;
    while (i < s.length) { re.lastIndex = i; m = re.exec(s); if (!m) throw new Error('?'); if (m[1]) tok.push({ n: parseFloat(m[1]) }); else if (m[2]) tok.push({ id: m[2] }); else tok.push({ op: m[3] === '**' ? '^' : m[3] }); i = re.lastIndex; while (s[i] === ' ') i++; }
    var k = 0; function peek() { return tok[k]; } function eat(o) { if (tok[k] && tok[k].op === o) { k++; return true; } return false; }
    var toR = function (x) { return deg ? x * Math.PI / 180 : x; }, fromR = function (x) { return deg ? x * 180 / Math.PI : x; };
    var F = { sin: function (x) { return Math.sin(toR(x)); }, cos: function (x) { return Math.cos(toR(x)); }, tan: function (x) { return Math.tan(toR(x)); }, asin: function (x) { return fromR(Math.asin(x)); }, acos: function (x) { return fromR(Math.acos(x)); }, atan: function (x) { return fromR(Math.atan(x)); },
      sqrt: Math.sqrt, ln: Math.log, log: Math.log10, abs: Math.abs, exp: Math.exp, round: Math.round, floor: Math.floor, ceil: Math.ceil };
    function fact(n) { if (n < 0 || n !== Math.floor(n) || n > 170) throw new Error('!'); var r = 1; for (var j = 2; j <= n; j++) r *= j; return r; }
    function expr() { var v = term(); for (;;) { if (eat('+')) v += term(); else if (eat('-')) v -= term(); else return v; } }
    function term() { var v = unary(); for (;;) { if (eat('*')) v *= unary(); else if (eat('/')) v /= unary(); else if (eat('%')) { var t = peek(); if (!t || t.op === ')' || t.op === '+' || t.op === '-') v /= 100; else v %= unary(); } else if (peek() && (peek().n != null || peek().id || peek().op === '(')) v *= unary(); else return v; } }
    function unary() { if (eat('-')) return -unary(); if (eat('+')) return unary(); return power(); }
    function power() { var b = post(); if (eat('^')) return Math.pow(b, unary()); return b; }
    function post() { var v = atom(); while (eat('!')) v = fact(v); return v; }
    function atom() {
      var t = tok[k++]; if (!t) throw new Error('end');
      if (t.n != null) return t.n;
      if (t.op === '(') { var v = expr(); eat(')'); return v; }
      if (t.id) { if (t.id === 'pi') return Math.PI; if (t.id === 'e') return Math.E; if (t.id === 'ans') return lastAns; if (F[t.id]) { var a = eat('(') ? (function () { var x = expr(); eat(')'); return x; })() : power(); return F[t.id](a); } }
      throw new Error('?');
    }
    var out = expr(); if (k < tok.length) throw new Error('?'); return out;
  }
  var lastAns = 0;
  function nice(v) { if (!isFinite(v)) return v > 0 ? '∞' : v < 0 ? '-∞' : 'Error'; var r = +v.toPrecision(12); return Math.abs(r) >= 1e15 || (Math.abs(r) < 1e-9 && r !== 0) ? r.toExponential(8).replace(/\.?0+e/, 'e') : r.toLocaleString('en-US', { maximumFractionDigits: 10 }).replace(/,/g, ','); }
  var calc = {
    id: 'calc', name: 'Calculator', glyph: g('<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M8 7h8M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 15h.01M12 15h.01M15.5 15h.01M8.5 18h.01M12 18h3.5"/>'),
    render: function (p) {
      var expr = '', sci = st.get('calc.sci', false), deg = st.get('calc.deg', true), hist = st.get('calc.hist', []);
      var basic = ['C', '(', ')', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '±', '0', '.', '='];
      var sciK = ['sin', 'cos', 'tan', '^', '√', 'ln', 'log', '!', 'π', 'e', '%', 'ans'];
      p.innerHTML = '<div class="o-row" style="justify-content:space-between"><h3>Calculator</h3><div class="o-row"><div class="o-seg" data-mode><button data-v="0">Basic</button><button data-v="1">Scientific</button></div><div class="o-seg" data-deg><button data-v="1">DEG</button><button data-v="0">RAD</button></div></div></div>' +
        '<div class="o-calc"><div class="disp"><div class="ex" data-ex></div><div class="res" data-res>0</div></div><div class="o-keys" data-sci style="--cols:6"></div><div class="o-keys" data-keys></div></div>' +
        '<div><h3 style="margin-bottom:6px">History</h3><ul class="o-list o-scroll" data-h style="max-height:120px"></ul></div>';
      var ex = p.querySelector('[data-ex]'), res = p.querySelector('[data-res]'), sk = p.querySelector('[data-sci]'), kk = p.querySelector('[data-keys]'), hl = p.querySelector('[data-h]');
      kk.innerHTML = basic.map(function (b) { return '<button class="' + (b === '=' ? 'eq' : /[÷×−+()]/.test(b) ? 'op' : b === 'C' || b === '±' ? 'fn' : '') + '" data-k="' + b + '">' + b + '</button>'; }).join('');
      sk.innerHTML = sciK.map(function (b) { return '<button class="fn" data-k="' + b + '">' + (b === '^' ? 'xʸ' : b === '!' ? 'n!' : b) + '</button>'; }).join('');
      function seg() {
        sk.style.display = sci ? '' : 'none';
        Array.prototype.forEach.call(p.querySelectorAll('[data-mode] button'), function (b) { b.classList.toggle('on', +b.dataset.v === (sci ? 1 : 0)); });
        Array.prototype.forEach.call(p.querySelectorAll('[data-deg] button'), function (b) { b.classList.toggle('on', +b.dataset.v === (deg ? 1 : 0)); });
        p.querySelector('[data-deg]').style.display = sci ? '' : 'none';
      }
      function drawH() { hl.innerHTML = hist.map(function (h, i) { return '<li data-hi="' + i + '" style="cursor:pointer"><span class="o-muted">' + esc(h.e) + '</span><b>' + esc(h.r) + '</b></li>'; }).join('') || '<li class="o-muted">Nothing yet</li>'; }
      function preview() { ex.textContent = expr; if (!expr) { res.textContent = '0'; return; } try { res.textContent = nice(calcEval(expr, deg)); res.style.opacity = .55; } catch (e) { res.style.opacity = .3; } }
      function press(k) {
        if (k === 'C') { expr = expr ? '' : expr; res.textContent = '0'; ex.textContent = ''; return; }
        if (k === '⌫') { expr = expr.slice(0, -1); preview(); return; }
        if (k === '=') { if (!expr) return; try { var v = calcEval(expr, deg); lastAns = v; var r = nice(v); hist.unshift({ e: expr, r: r }); hist = hist.slice(0, 30); st.set('calc.hist', hist); drawH(); ex.textContent = expr + ' ='; res.textContent = r; res.style.opacity = 1; expr = String(+v.toPrecision(12)); sh.sfx.tick(); } catch (e) { res.textContent = 'Error'; res.style.opacity = 1; } return; }
        if (k === '±') { expr = expr ? '-(' + expr + ')' : '-'; preview(); return; }
        if (['sin', 'cos', 'tan', 'ln', 'log', '√'].indexOf(k) >= 0) k = (k === '√' ? '√' : k) + '(';
        expr += k; preview();
      }
      p.addEventListener('click', function (e) {
        var b = e.target.closest('[data-k]'); if (b) { press(b.dataset.k); return; }
        var m = e.target.closest('[data-mode] button'); if (m) { sci = m.dataset.v === '1'; st.set('calc.sci', sci); seg(); }
        var d = e.target.closest('[data-deg] button'); if (d) { deg = d.dataset.v === '1'; st.set('calc.deg', deg); seg(); preview(); }
        var h = e.target.closest('[data-hi]'); if (h) { expr = hist[+h.dataset.hi].e; preview(); }
      });
      this.key = function (e) {
        var k = e.key, map = { '*': '×', '/': '÷', '-': '−', Enter: '=', '=': '=', Backspace: '⌫', Escape: null, Delete: 'C' };
        if (k in map) { if (map[k]) { press(map[k]); flash(map[k]); return true; } return false; }
        if (/^[0-9.+()^%!]$/.test(k)) { press(k); flash(k); return true; }
        if (e.ctrlKey && k === 'c') { copy(res.textContent); return true; }
      };
      function flash(k) { var b = p.querySelector('[data-k="' + k + '"]'); if (b) { b.classList.add('hit'); setTimeout(function () { b.classList.remove('hit'); }, 110); } }
      seg(); drawH();
    }
  };

  /* =============================================================== SCREEN RECORDER */
  var REC = { mr: null, chunks: [], t0: 0, url: '', stream: null };
  var recorder = {
    id: 'rec', name: 'Screen recorder', glyph: g('<rect x="3" y="6" width="13" height="12" rx="2.5"/><path d="M16 10.5l5-3v9l-5-3z"/><circle class="f" cx="8" cy="12" r="2"/>'),
    live: function () { return REC.mr ? '● ' + sh.fmt(Date.now() - REC.t0) : ''; },
    render: function (p) {
      var ok = !!(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia && window.MediaRecorder);
      p.innerHTML = '<h3>Screen recorder</h3>' + (ok ? '' : '<div class="o-card">This browser can\'t record the screen. Use Chrome or Edge.</div>') +
        '<div class="o-card" style="text-align:center"><div class="o-big-num" data-rt style="font-size:52px">00:00</div><p class="o-muted" data-rs style="margin:6px 0 0">Choose a window, a tab or the whole screen. Recording stays on this computer.</p></div>' +
        '<div class="o-row c"><label class="o-row" style="gap:8px"><button class="o-sw" data-mic aria-checked="' + !!st.get('rec.mic', false) + '"></button>Microphone</label><label class="o-row" style="gap:8px"><button class="o-sw" data-sys aria-checked="' + (st.get('rec.sys', true) !== false) + '"></button>System / tab audio</label>' +
        '<select class="o-sel" data-q><option value="8000000">High quality</option><option value="4000000">Balanced</option><option value="1500000">Small file</option></select></div>' +
        '<div class="o-row c"><button class="o-btn big holo" data-a="start"' + (ok ? '' : ' disabled') + '>● Start recording</button><button class="o-btn big warn" data-a="stop" style="display:none">■ Stop</button></div><div data-out></div>';
      var rt = p.querySelector('[data-rt]'), rs = p.querySelector('[data-rs]'), out = p.querySelector('[data-out]'), bS = p.querySelector('[data-a=start]'), bE = p.querySelector('[data-a=stop]');
      function showOut() { if (REC.url) out.innerHTML = '<video class="o-shot" src="' + REC.url + '" controls></video><div class="o-row c" style="margin-top:8px"><button class="o-btn pri" data-a="save">Save video (.webm)</button><button class="o-btn" data-a="discard">Discard</button></div>'; else out.innerHTML = ''; }
      function ui() { bS.style.display = REC.mr ? 'none' : ''; bE.style.display = REC.mr ? '' : 'none'; rs.innerHTML = REC.mr ? '<span class="o-rec-dot"></span> Recording… switch windows freely, it keeps going.' : 'Choose a window, a tab or the whole screen. Recording stays on this computer.'; }
      p.addEventListener('click', function (e) {
        var t = e.target.closest('[data-mic],[data-sys]'); if (t) { var v = t.getAttribute('aria-checked') !== 'true'; t.setAttribute('aria-checked', v); st.set(t.dataset.mic != null ? 'rec.mic' : 'rec.sys', v); return; }
        var b = e.target.closest('[data-a]'); if (!b) return;
        if (b.dataset.a === 'start') start(); if (b.dataset.a === 'stop') stop();
        if (b.dataset.a === 'save') download(REC.url, 'oasis-recording-' + stamp() + '.webm');
        if (b.dataset.a === 'discard') { URL.revokeObjectURL(REC.url); REC.url = ''; showOut(); }
      });
      function start() {
        navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 60 }, audio: st.get('rec.sys', true) !== false }).then(function (disp) {
          var tracks = disp.getTracks();
          var withMic = st.get('rec.mic', false) ? navigator.mediaDevices.getUserMedia({ audio: true }).catch(function () { return null; }) : Promise.resolve(null);
          return withMic.then(function (mic) {
            var stream = disp;
            if (mic) { // mix system + mic into one track
              var c = new (window.AudioContext || window.webkitAudioContext)(), dst = c.createMediaStreamDestination();
              if (disp.getAudioTracks().length) c.createMediaStreamSource(new MediaStream(disp.getAudioTracks())).connect(dst);
              c.createMediaStreamSource(mic).connect(dst);
              stream = new MediaStream(disp.getVideoTracks().concat(dst.stream.getAudioTracks()));
              tracks = tracks.concat(mic.getTracks());
            }
            var types = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'], type = types.find(function (t) { return MediaRecorder.isTypeSupported(t); });
            REC.mr = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: +p.querySelector('[data-q]').value });
            REC.chunks = []; REC.stream = tracks; REC.t0 = Date.now();
            REC.mr.ondataavailable = function (ev) { if (ev.data.size) REC.chunks.push(ev.data); };
            REC.mr.onstop = function () { if (REC.url) URL.revokeObjectURL(REC.url); REC.url = URL.createObjectURL(new Blob(REC.chunks, { type: 'video/webm' })); REC.mr = null; REC.stream.forEach(function (t) { t.stop(); }); ui(); showOut(); sh.toast('Recording ready · <b>open the toolbox to save it</b>', { life: 6 }); };
            disp.getVideoTracks()[0].addEventListener('ended', stop);
            REC.mr.start(1000); ui(); sh.sfx.ok();
          });
        }).catch(function (err) { rs.textContent = err && err.name === 'NotAllowedError' ? 'Recording was cancelled.' : 'Could not start: ' + (err && err.message || err); });
      }
      function stop() { if (REC.mr && REC.mr.state !== 'inactive') REC.mr.stop(); }
      this.frame = function () { rt.textContent = REC.mr ? sh.fmt(Date.now() - REC.t0) : '00:00'; };
      ui(); showOut();
    }
  };

  /* =============================================================== SCREENSHOT */
  var shot = {
    id: 'shot', name: 'Screenshot', glyph: g('<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.5-2h5L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="13" r="3.4"/>'),
    render: function (p) {
      p.innerHTML = '<h3>Screenshot</h3><p class="o-muted" style="margin:0">Captures the 3D scene behind this window at full resolution (the OASIS home, or the world you are in).</p>' +
        '<div class="o-row c"><button class="o-btn big holo" data-a="snap">Capture scene</button><button class="o-btn big" data-a="delay">In 3 seconds</button></div><div data-o></div>';
      var o = p.querySelector('[data-o]');
      function snap() {
        var el = sh.current() && doc.querySelector('.o-win.open'); if (el) el.style.visibility = 'hidden';
        OASIS.captureFrame(function (url) {
          if (el) el.style.visibility = '';
          if (!url) { o.innerHTML = '<div class="o-card">Could not capture this page.</div>'; return; }
          sh.tone(1800, 0.05, { vol: 0.08, type: 'square' }); sh.tone(900, 0.08, { delay: 0.05, vol: 0.05 });
          var f = doc.createElement('div'); f.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:99;pointer-events:none;transition:opacity .5s'; doc.body.appendChild(f); setTimeout(function () { f.style.opacity = 0; setTimeout(function () { f.remove(); }, 500); }, 30);
          o.innerHTML = '<img class="o-shot" src="' + url + '" alt="screenshot"><div class="o-row c" style="margin-top:8px"><button class="o-btn pri" data-a="save">Save PNG</button><button class="o-btn" data-a="copyimg">Copy image</button></div>';
          o.dataset.url = url;
        });
      }
      p.addEventListener('click', function (e) {
        var b = e.target.closest('[data-a]'); if (!b) return;
        if (b.dataset.a === 'snap') snap();
        if (b.dataset.a === 'delay') { var n = 3; b.textContent = n + '…'; var iv = setInterval(function () { n--; if (n > 0) { b.textContent = n + '…'; sh.sfx.tick(); } else { clearInterval(iv); b.textContent = 'In 3 seconds'; snap(); } }, 1000); }
        if (b.dataset.a === 'save') download(o.dataset.url, 'oasis-' + stamp() + '.png');
        if (b.dataset.a === 'copyimg') fetch(o.dataset.url).then(function (r) { return r.blob(); }).then(function (bl) { return navigator.clipboard.write([new ClipboardItem({ 'image/png': bl })]); }).then(function () { sh.toast('Image copied'); }, function () { sh.toast('Copy not allowed here · use Save'); });
      });
    }
  };

  /* =============================================================== NOTES */
  var notes = {
    id: 'notes', name: 'Notes', glyph: g('<path d="M6 3.5h9l3.5 3.5v13.5H6z"/><path d="M15 3.5V7h3.5M9 11h6M9 14.5h6M9 18h3.5"/>'),
    render: function (p) {
      var list = st.get('notes', null) || [{ id: 1, body: 'Welcome to Notes.\nEverything you type is saved automatically, per O-Account.', at: Date.now() }], cur = list[0].id, saveT;
      p.innerHTML = '<div class="o-row" style="justify-content:space-between"><h3>Notes</h3><div class="o-row"><button class="o-btn" data-a="new">+ New</button><button class="o-btn" data-a="dl">Export .txt</button><button class="o-btn warn" data-a="del">Delete</button></div></div>' +
        '<div class="o-notes"><ul class="o-scroll" data-l></ul><textarea class="o-ta o-scroll" data-t placeholder="Type…" style="min-height:280px"></textarea></div><small class="o-muted" data-s></small>';
      var ul = p.querySelector('[data-l]'), ta = p.querySelector('[data-t]'), s = p.querySelector('[data-s]');
      function find() { return list.find(function (n) { return n.id === cur; }); }
      function draw() { ul.innerHTML = list.map(function (n) { var t = (n.body.split('\n')[0] || 'Empty note').slice(0, 40); return '<li data-id="' + n.id + '" class="' + (n.id === cur ? 'on' : '') + '">' + esc(t) + '<small>' + new Date(n.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + '</small></li>'; }).join(''); var n = find(); ta.value = n ? n.body : ''; }
      function save() { st.set('notes', list); s.textContent = 'Saved · ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
      ta.addEventListener('input', function () { var n = find(); if (!n) return; n.body = ta.value; n.at = Date.now(); clearTimeout(saveT); saveT = setTimeout(function () { save(); var li = ul.querySelector('.on'); if (li) li.firstChild.textContent = (n.body.split('\n')[0] || 'Empty note').slice(0, 40); }, 300); });
      p.addEventListener('click', function (e) {
        var li = e.target.closest('[data-id]'); if (li) { cur = +li.dataset.id; draw(); return; }
        var b = e.target.closest('[data-a]'); if (!b) return;
        if (b.dataset.a === 'new') { var n = { id: Date.now(), body: '', at: Date.now() }; list.unshift(n); cur = n.id; save(); draw(); ta.focus(); }
        if (b.dataset.a === 'del') { if (list.length <= 1) { list[0].body = ''; } else { list = list.filter(function (n) { return n.id !== cur; }); cur = list[0].id; } save(); draw(); }
        if (b.dataset.a === 'dl') { var u = URL.createObjectURL(new Blob([find().body], { type: 'text/plain' })); download(u, 'oasis-note-' + stamp() + '.txt'); }
      });
      draw();
    }
  };

  /* =============================================================== WORLD CLOCK */
  var ZONES = [['Asia/Kolkata', 'India (IST)'], ['Asia/Dubai', 'Dubai'], ['Europe/London', 'London'], ['Europe/Paris', 'Paris'], ['Europe/Berlin', 'Berlin'], ['Europe/Moscow', 'Moscow'], ['America/New_York', 'New York'], ['America/Chicago', 'Chicago'], ['America/Denver', 'Denver'], ['America/Los_Angeles', 'Los Angeles'], ['America/Sao_Paulo', 'São Paulo'], ['America/Toronto', 'Toronto'], ['Asia/Singapore', 'Singapore'], ['Asia/Shanghai', 'Shanghai'], ['Asia/Hong_Kong', 'Hong Kong'], ['Asia/Tokyo', 'Tokyo'], ['Asia/Seoul', 'Seoul'], ['Asia/Kathmandu', 'Kathmandu'], ['Asia/Dhaka', 'Dhaka'], ['Asia/Karachi', 'Karachi'], ['Asia/Jakarta', 'Jakarta'], ['Australia/Sydney', 'Sydney'], ['Pacific/Auckland', 'Auckland'], ['Africa/Cairo', 'Cairo'], ['Africa/Nairobi', 'Nairobi'], ['Africa/Lagos', 'Lagos'], ['UTC', 'UTC']];
  function zname(z) { var f = ZONES.find(function (x) { return x[0] === z; }); return f ? f[1] : z; }
  var clocks = {
    id: 'clock', name: 'World clock', glyph: g('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17M12 3.5c-2.5 2.6-2.5 14.4 0 17"/>'),
    render: function (p) {
      var mine = st.get('clocks', ['Asia/Kolkata', 'Europe/London', 'America/New_York', 'Asia/Tokyo']);
      p.innerHTML = '<div class="o-row" style="justify-content:space-between"><h3>World clock</h3><div class="o-row"><select class="o-sel" data-z>' + ZONES.map(function (z) { return '<option value="' + z[0] + '">' + z[1] + '</option>'; }).join('') + '</select><button class="o-btn" data-a="add">Add</button></div></div><div class="o-list o-scroll" data-c style="gap:6px"></div>';
      var box = p.querySelector('[data-c]');
      function face(h, m, s) { var a = function (v, L, w, c) { var r = (v - 90) * Math.PI / 180; return '<line x1="22" y1="22" x2="' + (22 + Math.cos(r) * L) + '" y2="' + (22 + Math.sin(r) * L) + '" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round"/>'; }; return '<svg class="o-mini-face" viewBox="0 0 44 44"><circle cx="22" cy="22" r="20" fill="rgba(255,255,255,.06)" stroke="rgba(255,255,255,.25)"/>' + a(h * 30 + m / 2, 10, 2.6, '#fff') + a(m * 6, 15, 1.8, '#dfe6f5') + a(s * 6, 17, 1, 'var(--o-acc)') + '</svg>'; }
      function draw() {
        var now = new Date(), localOff = -now.getTimezoneOffset();
        box.innerHTML = mine.map(function (z, i) {
          var parts = {}; new Intl.DateTimeFormat('en-GB', { timeZone: z, hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23', weekday: 'short', day: 'numeric', month: 'short' }).formatToParts(now).forEach(function (q) { parts[q.type] = q.value; });
          var h = +parts.hour, m = +parts.minute, s = +parts.second;
          var zoneNow = new Date(now.toLocaleString('en-US', { timeZone: z })), off = Math.round((zoneNow - new Date(now.toLocaleString('en-US'))) / 60000), dh = off / 60;
          var t = OASIS.settings.get('clock24') ? (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m : ((h % 12) || 12) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' am' : ' pm');
          return '<div class="o-clockrow">' + face(h, m, s) + '<div class="n"><b>' + esc(zname(z)) + (h >= 6 && h < 18 ? ' ☀' : ' ☾') + '</b><small>' + parts.weekday + ' ' + parts.day + ' ' + parts.month + ' · ' + (dh === 0 ? 'same time as you' : (dh > 0 ? '+' : '') + (Math.round(dh * 10) / 10) + 'h') + '</small></div><div class="t">' + t + '</div><button class="o-x" data-rm="' + i + '" aria-label="Remove" style="margin-left:6px;width:28px;height:28px">' + sh.glyph.x + '</button></div>';
        }).join('');
      }
      p.addEventListener('click', function (e) {
        var r = e.target.closest('[data-rm]'); if (r) { mine.splice(+r.dataset.rm, 1); st.set('clocks', mine); draw(); return; }
        if (e.target.closest('[data-a=add]')) { var z = p.querySelector('[data-z]').value; if (mine.indexOf(z) < 0) { mine.push(z); st.set('clocks', mine); draw(); } }
      });
      draw(); var last = 0;
      this.frame = function () { var s = Math.floor(Date.now() / 1000); if (s !== last) { last = s; draw(); } };
    }
  };

  /* =============================================================== UNIT CONVERTER */
  var UNITS = {
    Length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, yd: 0.9144, ft: 0.3048, 'in': 0.0254, nmi: 1852 },
    Mass: { kg: 1, g: 0.001, mg: 1e-6, t: 1000, lb: 0.45359237, oz: 0.028349523, st: 6.35029318 },
    Speed: { 'km/h': 1 / 3.6, 'm/s': 1, mph: 0.44704, knot: 0.514444, 'ft/s': 0.3048 },
    Area: { 'm²': 1, 'km²': 1e6, 'ft²': 0.09290304, acre: 4046.8564224, hectare: 10000, 'sq yd': 0.83612736 },
    Volume: { L: 1, mL: 0.001, 'm³': 1000, gal: 3.785411784, 'UK gal': 4.54609, cup: 0.2365882365, 'fl oz': 0.0295735296 },
    Data: { B: 1, KB: 1000, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1048576, GiB: 1073741824, bit: 0.125 },
    Time: { s: 1, ms: 0.001, min: 60, h: 3600, day: 86400, week: 604800, year: 31557600 },
    Temperature: { '°C': 'c', '°F': 'f', K: 'k' }
  };
  function conv(cat, v, a, b) {
    if (cat !== 'Temperature') return v * UNITS[cat][a] / UNITS[cat][b];
    var c = a === '°C' ? v : a === '°F' ? (v - 32) * 5 / 9 : v - 273.15;
    return b === '°C' ? c : b === '°F' ? c * 9 / 5 + 32 : c + 273.15;
  }
  var converter = {
    id: 'units', name: 'Unit converter', glyph: g('<path d="M4 8h13l-3-3M20 16H7l3 3"/>'),
    render: function (p) {
      var cat = st.get('units.cat', 'Length');
      p.innerHTML = '<h3>Unit converter</h3><div class="o-seg" data-cat>' + Object.keys(UNITS).map(function (c) { return '<button data-c="' + c + '">' + c + '</button>'; }).join('') + '</div>' +
        '<div class="o-card"><div class="o-row"><input class="o-in" data-v type="number" value="1" style="flex:1;font-size:22px"><select class="o-sel" data-a></select></div>' +
        '<div class="o-row c" style="margin:8px 0"><button class="o-btn" data-swap>⇅ swap</button></div>' +
        '<div class="o-row"><div class="o-in" data-r style="flex:1;font-size:22px;font-variant-numeric:tabular-nums">-</div><select class="o-sel" data-b></select></div></div><div class="o-grid2" data-all></div>';
      var v = p.querySelector('[data-v]'), A = p.querySelector('[data-a]'), B = p.querySelector('[data-b]'), R = p.querySelector('[data-r]'), all = p.querySelector('[data-all]');
      function setCat(c) {
        cat = c; st.set('units.cat', c); var u = Object.keys(UNITS[c]);
        A.innerHTML = B.innerHTML = u.map(function (x) { return '<option>' + x + '</option>'; }).join(''); B.selectedIndex = Math.min(1, u.length - 1);
        Array.prototype.forEach.call(p.querySelectorAll('[data-cat] button'), function (b) { b.classList.toggle('on', b.dataset.c === c); }); run();
      }
      function run() {
        var x = parseFloat(v.value); if (isNaN(x)) { R.textContent = '-'; all.innerHTML = ''; return; }
        R.textContent = nice(conv(cat, x, A.value, B.value));
        all.innerHTML = Object.keys(UNITS[cat]).filter(function (u) { return u !== A.value; }).map(function (u) { return '<div class="o-card" style="padding:10px 12px"><small class="o-muted">' + u + '</small><div style="font:600 17px var(--o-font)">' + nice(conv(cat, x, A.value, u)) + '</div></div>'; }).join('');
      }
      p.addEventListener('click', function (e) { var c = e.target.closest('[data-c]'); if (c) setCat(c.dataset.c); if (e.target.closest('[data-swap]')) { var t = A.value; A.value = B.value; B.value = t; run(); } });
      p.addEventListener('input', run); p.addEventListener('change', run);
      setCat(cat);
    }
  };

  /* =============================================================== COLOUR PICKER */
  function hex2rgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function rgb2hsl(r, g2, b) { r /= 255; g2 /= 255; b /= 255; var mx = Math.max(r, g2, b), mn = Math.min(r, g2, b), h = 0, s = 0, l = (mx + mn) / 2; if (mx !== mn) { var d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g2 - b) / d + (g2 < b ? 6 : 0) : mx === g2 ? (b - r) / d + 2 : (r - g2) / d + 4; h /= 6; } return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)]; }
  function hsl2hex(h, s, l) { s /= 100; l /= 100; var f = function (n) { var k = (n + h / 30) % 12, a = s * Math.min(l, 1 - l), c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return ('0' + Math.round(c * 255).toString(16)).slice(-2); }; return '#' + f(0) + f(8) + f(4); }
  var colour = {
    id: 'colour', name: 'Colour picker', glyph: g('<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 2-1 1.6-2.1-.5-1.3.4-2.4 1.8-2.4h1.6a3.5 3.5 0 0 0 3.5-3.5c0-5-3.8-9-8.5-9z"/><circle class="f" cx="7.5" cy="11" r="1.2"/><circle class="f" cx="10.5" cy="7.5" r="1.2"/><circle class="f" cx="15" cy="8" r="1.2"/>'),
    render: function (p) {
      var col = st.get('colour', '#6fd6ff'), saved = st.get('colours', []);
      p.innerHTML = '<div class="o-row" style="justify-content:space-between"><h3>Colour picker</h3><div class="o-row"><input type="color" data-c style="width:44px;height:36px;border:0;background:none;cursor:pointer">' + (window.EyeDropper ? '<button class="o-btn pri" data-a="drop">Pick from screen</button>' : '') + '<button class="o-btn" data-a="save">Save</button></div></div>' +
        '<div class="o-swatch" data-sw></div><div class="o-grid2" data-f></div><h3>Harmonies</h3><div class="o-row" data-h></div><h3>Saved</h3><div class="o-row" data-s></div>';
      var ci = p.querySelector('[data-c]');
      function set(c) {
        col = c; st.set('colour', c); ci.value = c; var rgb = hex2rgb(c), hsl = rgb2hsl(rgb[0], rgb[1], rgb[2]);
        p.querySelector('[data-sw]').style.background = 'linear-gradient(135deg,' + c + ',' + hsl2hex(hsl[0], hsl[1], Math.max(5, hsl[2] - 25)) + ')';
        var f = { HEX: c.toUpperCase(), RGB: 'rgb(' + rgb.join(', ') + ')', HSL: 'hsl(' + hsl[0] + ', ' + hsl[1] + '%, ' + hsl[2] + '%)', 'THREE.js': '0x' + c.slice(1).toLowerCase() };
        p.querySelector('[data-f]').innerHTML = Object.keys(f).map(function (k) { return '<button class="o-btn" data-copy="' + f[k] + '" style="justify-content:space-between"><span class="o-muted">' + k + '</span><b>' + f[k] + '</b></button>'; }).join('');
        var hs = [['Complement', 180], ['Triad', 120], ['Triad', 240], ['Analog', 30], ['Analog', -30], ['Split', 150]];
        p.querySelector('[data-h]').innerHTML = hs.map(function (h) { var x = hsl2hex((hsl[0] + h[1] + 360) % 360, hsl[1], hsl[2]); return '<button class="o-btn" data-pick="' + x + '" title="' + h[0] + '"><i style="width:16px;height:16px;border-radius:50%;background:' + x + '"></i>' + x + '</button>'; }).join('');
        p.querySelector('[data-s]').innerHTML = saved.map(function (x) { return '<button data-pick="' + x + '" title="' + x + '" style="width:34px;height:34px;border-radius:10px;border:1px solid rgba(255,255,255,.2);cursor:pointer;background:' + x + '"></button>'; }).join('') || '<span class="o-muted">Nothing saved yet</span>';
      }
      ci.addEventListener('input', function () { set(ci.value); });
      p.addEventListener('click', function (e) {
        var c = e.target.closest('[data-copy]'); if (c) copy(c.dataset.copy);
        var k = e.target.closest('[data-pick]'); if (k) set(k.dataset.pick);
        var b = e.target.closest('[data-a]'); if (!b) return;
        if (b.dataset.a === 'drop') new window.EyeDropper().open().then(function (r) { set(r.sRGBHex.length === 7 ? r.sRGBHex : '#ffffff'); }, function () {});
        if (b.dataset.a === 'save' && saved.indexOf(col) < 0) { saved.unshift(col); saved = saved.slice(0, 24); st.set('colours', saved); set(col); }
      });
      set(col);
    }
  };

  /* =============================================================== PASSWORD GENERATOR */
  var password = {
    id: 'pass', name: 'Password generator', glyph: g('<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle class="f" cx="12" cy="15.5" r="1.4"/>'),
    render: function (p) {
      var o = st.get('pass', { len: 20, up: true, lo: true, num: true, sym: true, amb: true });
      p.innerHTML = '<h3>Password generator</h3><div class="o-card"><div data-pw style="font:600 22px/1.3 ui-monospace,Consolas,monospace;word-break:break-all;min-height:58px;user-select:text"></div><div class="o-meter" style="margin-top:10px"><i data-m></i></div><small class="o-muted" data-e></small></div>' +
        '<div class="o-row c"><button class="o-btn big holo" data-a="gen">Generate</button><button class="o-btn big pri" data-a="copy">Copy</button></div>' +
        '<div class="o-field"><div><b>Length</b></div><div class="o-row"><input type="range" class="o-range" data-len min="6" max="64" value="' + o.len + '"><span class="val" data-lv>' + o.len + '</span></div></div>' +
        [['up', 'Uppercase A-Z'], ['lo', 'Lowercase a-z'], ['num', 'Numbers 0-9'], ['sym', 'Symbols !@#…'], ['amb', 'Avoid look-alikes (0 O l 1 I)']].map(function (x) { return '<div class="o-field"><div><b>' + x[1] + '</b></div><button class="o-sw" data-o="' + x[0] + '" aria-checked="' + !!o[x[0]] + '"></button></div>'; }).join('') +
        '<p class="o-muted" style="font-size:12px;margin:0">Made with your browser\'s cryptographic random generator. Nothing is stored or sent anywhere.</p>';
      var pw = p.querySelector('[data-pw]');
      function gen() {
        var amb = /[0O1lI|`'"]/g, sets = [o.up && 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', o.lo && 'abcdefghijklmnopqrstuvwxyz', o.num && '0123456789', o.sym && '!@#$%^&*()-_=+[]{};:,.<>/?~'].filter(Boolean).map(function (s) { return o.amb ? s.replace(amb, '') : s; });
        if (!sets.length) { pw.textContent = 'Pick at least one set'; return; }
        var all = sets.join(''), r = new Uint32Array(o.len + sets.length), out = [];
        crypto.getRandomValues(r);
        sets.forEach(function (s, i) { out.push(s[r[i] % s.length]); });                    // at least one of each
        for (var i = sets.length; i < o.len; i++) out.push(all[r[i] % all.length]);
        for (var j = out.length - 1; j > 0; j--) { var k = crypto.getRandomValues(new Uint32Array(1))[0] % (j + 1), t = out[j]; out[j] = out[k]; out[k] = t; }
        pw.textContent = out.join('');
        var bits = Math.round(o.len * Math.log2(all.length)); p.querySelector('[data-m]').style.width = Math.min(100, bits / 1.3) + '%';
        p.querySelector('[data-e]').textContent = bits + ' bits of entropy · ' + (bits < 50 ? 'weak' : bits < 80 ? 'good' : bits < 110 ? 'strong' : 'extremely strong');
      }
      p.addEventListener('click', function (e) {
        var s = e.target.closest('[data-o]'); if (s) { o[s.dataset.o] = !o[s.dataset.o]; s.setAttribute('aria-checked', o[s.dataset.o]); st.set('pass', o); gen(); }
        var b = e.target.closest('[data-a]'); if (b && b.dataset.a === 'gen') { gen(); sh.sfx.tick(); } if (b && b.dataset.a === 'copy') copy(pw.textContent);
      });
      p.querySelector('[data-len]').addEventListener('input', function (e) { o.len = +e.target.value; p.querySelector('[data-lv]').textContent = o.len; st.set('pass', o); gen(); });
      gen();
    }
  };

  /* =============================================================== FOCUS SOUNDS (rain, brown noise, ocean, café hum) */
  var FS = { ctx: null, nodes: null, kind: '', vol: st.get('focus.vol', 0.5) };
  function focusStop() { if (FS.nodes) { FS.nodes.forEach(function (n) { try { n.stop ? n.stop() : n.disconnect(); } catch (e) {} }); FS.nodes = null; } FS.kind = ''; }
  function focusPlay(kind) {
    focusStop(); if (!kind) return;
    var c = FS.ctx = FS.ctx || new (window.AudioContext || window.webkitAudioContext)(); if (c.state === 'suspended') c.resume();
    var len = c.sampleRate * 4, buf = c.createBuffer(2, len, c.sampleRate);
    for (var ch = 0; ch < 2; ch++) { var d = buf.getChannelData(ch), last = 0; for (var i = 0; i < len; i++) { var w = Math.random() * 2 - 1; if (kind === 'brown' || kind === 'ocean') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; } }
    var src = c.createBufferSource(); src.buffer = buf; src.loop = true;
    var f = c.createBiquadFilter(), gn = c.createGain(); gn.gain.value = FS.vol * 0.5;
    f.type = kind === 'rain' ? 'highpass' : 'lowpass'; f.frequency.value = kind === 'rain' ? 900 : kind === 'cafe' ? 700 : kind === 'ocean' ? 600 : 400;
    src.connect(f); f.connect(gn); gn.connect(c.destination); src.start();
    FS.nodes = [src, f, gn];
    if (kind === 'ocean') { var l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 0.09; lg.gain.value = FS.vol * 0.4; l.connect(lg); lg.connect(gn.gain); l.start(); FS.nodes.push(l, lg); }
    if (kind === 'rain') { var f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 7000; f.disconnect(); f.connect(f2); f2.connect(gn); FS.nodes.push(f2); }
    FS.gain = gn; FS.kind = kind;
  }
  var focus = {
    id: 'focus', name: 'Focus sounds', glyph: g('<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="13.5" width="4" height="6.5" rx="1.5"/><rect x="17" y="13.5" width="4" height="6.5" rx="1.5"/>'),
    live: function () { return FS.kind ? '♪' : ''; },
    render: function (p) {
      var K = [['rain', 'Soft rain', '🌧'], ['ocean', 'Ocean waves', '🌊'], ['brown', 'Deep brown noise', '🟤'], ['cafe', 'Quiet hum', '☕']];
      p.innerHTML = '<h3>Focus sounds</h3><p class="o-muted" style="margin:0">Generated live, they keep playing while you work or play. Pairs well with the Pomodoro timer.</p><div class="o-grid2" data-k>' +
        K.map(function (k) { return '<button class="o-card" data-k="' + k[0] + '" style="cursor:pointer;text-align:left;color:inherit;font:inherit"><div style="font-size:28px">' + k[2] + '</div><b>' + k[1] + '</b><br><small class="o-muted" data-st></small></button>'; }).join('') + '</div>' +
        '<div class="o-field"><div><b>Volume</b></div><input type="range" class="o-range" data-v min="0" max="1" step="0.01" value="' + FS.vol + '"></div>';
      function draw() { Array.prototype.forEach.call(p.querySelectorAll('[data-k] [data-k], [data-k].o-card'), function (b) { var on = b.dataset.k === FS.kind; b.style.borderColor = on ? 'var(--o-acc)' : ''; b.style.boxShadow = on ? '0 0 24px color-mix(in srgb, var(--o-acc) 35%, transparent)' : ''; var s = b.querySelector('[data-st]'); if (s) s.textContent = on ? 'Playing · click to stop' : 'Play'; }); }
      p.addEventListener('click', function (e) { var b = e.target.closest('.o-card[data-k]'); if (b) { focusPlay(FS.kind === b.dataset.k ? '' : b.dataset.k); draw(); } });
      p.querySelector('[data-v]').addEventListener('input', function (e) { FS.vol = +e.target.value; st.set('focus.vol', FS.vol); if (FS.gain) FS.gain.gain.value = FS.vol * 0.5; });
      draw();
    }
  };

  /* =============================================================== TEXT TOOLS */
  var text = {
    id: 'text', name: 'Text tools', glyph: g('<path d="M5 6h14M12 6v13M8.5 19h7"/>'),
    render: function (p) {
      p.innerHTML = '<h3>Text tools</h3><textarea class="o-ta o-scroll" data-t rows="8" placeholder="Paste or type text…">' + esc(st.get('text', '')) + '</textarea>' +
        '<div class="o-grid2" data-s style="grid-template-columns:repeat(auto-fill,minmax(120px,1fr))"></div>' +
        '<div class="o-row">' + [['up', 'UPPERCASE'], ['lo', 'lowercase'], ['ti', 'Title Case'], ['se', 'Sentence case'], ['sl', 'slug-case'], ['tr', 'Trim spaces'], ['rv', 'Reverse']].map(function (x) { return '<button class="o-btn" data-x="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '<button class="o-btn pri" data-x="cp">Copy</button></div>';
      var t = p.querySelector('[data-t]');
      function stats() {
        var v = t.value, w = (v.match(/\S+/g) || []).length; st.set('text', v);
        var s = [['Words', w], ['Characters', v.length], ['No spaces', v.replace(/\s/g, '').length], ['Lines', v ? v.split('\n').length : 0], ['Sentences', (v.match(/[^.!?]+[.!?]+/g) || []).length], ['Reading time', Math.max(0, Math.ceil(w / 230)) + ' min']];
        p.querySelector('[data-s]').innerHTML = s.map(function (x) { return '<div class="o-card" style="padding:9px 12px"><small class="o-muted">' + x[0] + '</small><div style="font:600 18px var(--o-font)">' + x[1] + '</div></div>'; }).join('');
      }
      t.addEventListener('input', stats);
      p.addEventListener('click', function (e) {
        var b = e.target.closest('[data-x]'); if (!b) return; var v = t.value, x = b.dataset.x;
        if (x === 'cp') return copy(v);
        t.value = x === 'up' ? v.toUpperCase() : x === 'lo' ? v.toLowerCase() : x === 'ti' ? v.toLowerCase().replace(/\b\w/g, function (c) { return c.toUpperCase(); }) : x === 'se' ? v.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, function (c) { return c.toUpperCase(); }) : x === 'sl' ? v.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : x === 'tr' ? v.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim() : v.split('').reverse().join('');
        stats(); sh.sfx.tick();
      });
      stats();
    }
  };

  /* =============================================================== SYSTEM MONITOR */
  var fpsHist = [], lastF = performance.now();
  (function loop(now) { var d = now - lastF; lastF = now; if (d < 500) { fpsHist.push(d); if (fpsHist.length > 180) fpsHist.shift(); } requestAnimationFrame(loop); })(performance.now());
  var gpuName = '';
  try { var cv = doc.createElement('canvas'), gl = cv.getContext('webgl'), dbg = gl && gl.getExtension('WEBGL_debug_renderer_info'); gpuName = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl ? gl.getParameter(gl.RENDERER) : 'WebGL unavailable'; var lose = gl && gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); } catch (e) {}
  var system = {
    id: 'sys', name: 'System monitor', glyph: g('<path d="M3 12h3.5l2.5-6 4 12 2.5-6H21"/>'),
    render: function (p) {
      var bat = '', net = '', store = '';
      p.innerHTML = '<h3>System monitor</h3><div class="o-row" style="justify-content:space-between"><div><span class="o-big-num" data-fps style="font-size:44px;text-align:left">--</span> <span class="o-muted">FPS</span></div><div class="o-muted" data-ms></div></div><canvas class="o-graph" data-g width="640" height="110"></canvas><div class="o-grid2" data-i></div>';
      if (navigator.getBattery) navigator.getBattery().then(function (b) { bat = Math.round(b.level * 100) + '%' + (b.charging ? ' ⚡ charging' : ''); });
      if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(function (e) { store = (e.usage / 1048576).toFixed(1) + ' MB used'; });
      var cn = navigator.connection; if (cn) net = (cn.effectiveType || '') + (cn.downlink ? ' · ' + cn.downlink + ' Mb/s' : '');
      var cv2 = p.querySelector('[data-g]'), c2 = cv2.getContext('2d'), info = p.querySelector('[data-i]'), last = 0;
      this.frame = function (now) {
        if (now - last < 250) return; last = now;
        var avg = fpsHist.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, fpsHist.length), fps = Math.round(1000 / Math.max(1, avg));
        p.querySelector('[data-fps]').textContent = fps; p.querySelector('[data-ms]').textContent = avg.toFixed(1) + ' ms / frame · worst ' + Math.max.apply(null, fpsHist.concat([0])).toFixed(0) + ' ms';
        var W = cv2.width, H = cv2.height; c2.clearRect(0, 0, W, H);
        c2.strokeStyle = 'rgba(255,255,255,.08)'; [16.7, 33.3].forEach(function (ms) { var y = H - ms / 50 * H; c2.beginPath(); c2.moveTo(0, y); c2.lineTo(W, y); c2.stroke(); });
        var gr = c2.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, '#ff6ad5'); gr.addColorStop(.5, '#6fd6ff'); gr.addColorStop(1, '#7dffb2');
        c2.strokeStyle = gr; c2.lineWidth = 2; c2.beginPath(); fpsHist.forEach(function (d, i) { var x = i / 179 * W, y = H - Math.min(50, d) / 50 * H; i ? c2.lineTo(x, y) : c2.moveTo(x, y); }); c2.stroke();
        var mem = performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(0) + ' / ' + (performance.memory.jsHeapSizeLimit / 1048576).toFixed(0) + ' MB' : 'n/a';
        var rows = [['Graphics', gpuName], ['Quality tier', OASIS.deviceTier()], ['Screen', screen.width + '×' + screen.height + ' @' + (window.devicePixelRatio || 1) + 'x'], ['CPU threads', navigator.hardwareConcurrency || '?'], ['Memory (approx.)', navigator.deviceMemory ? navigator.deviceMemory + ' GB+' : 'n/a'], ['JS heap', mem], ['Battery', bat || 'n/a'], ['Network', net || (navigator.onLine ? 'online' : 'offline')], ['Saved data', store || '…'], ['OASIS', OASIS.version + ' · ' + (OASIS.account ? OASIS.account.current().name : 'Guest')], ['Session', sh.fmt(performance.now())]];
        info.innerHTML = rows.map(function (r) { return '<div class="o-card" style="padding:9px 12px"><small class="o-muted">' + r[0] + '</small><div style="font-weight:500;word-break:break-word">' + esc(String(r[1])) + '</div></div>'; }).join('');
      };
    }
  };

  var TOOLS = OASIS.TOOLS = [stopwatch, timer, calc, recorder, shot, notes, clocks, converter, colour, password, focus, text, system];

  /* =============================================================== the toolbox window */
  var active = null, raf = 0, pane = null, nav = null;
  sh.app('tools', {
    title: 'Toolbox', kind: 'win', w: 880, h: 620,
    build: function (body, el) {
      el.querySelector('.sub').textContent = 'Alt + T';
      body.innerHTML = '<nav class="o-tools-nav o-scroll"></nav><section class="o-pane o-scroll"></section>';
      nav = body.querySelector('nav'); pane = body.querySelector('section');
      nav.innerHTML = TOOLS.map(function (t, i) { return '<button data-t="' + t.id + '">' + OASIS.metalIcon('o-mini', t.glyph, '', '', i * 0.3).replace('<button', '<span').replace('</button>', '</span>').replace('<span class="o-tip"></span>', '') + '<span class="n">' + t.name + '</span><span class="live"></span></button>'; }).join('');
      nav.addEventListener('click', function (e) { var b = e.target.closest('[data-t]'); if (b) select(b.dataset.t); });
      body.addEventListener('keydown', function (e) { if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return; if (active && active.key && active.key(e)) e.preventDefault(); });
      el.tabIndex = -1;
    },
    open: function (id) { select(id || (active && active.id) || st.get('tool', 'stopwatch')); loop(); setTimeout(function () { var e = doc.querySelector('.o-win.open'); if (e && !e.contains(doc.activeElement)) e.focus(); }, 60); },
    focus: function (id) { if (id) select(id); },
    close: function () { cancelAnimationFrame(raf); }
  });
  function select(id) {
    var t = TOOLS.find(function (x) { return x.id === id; }) || TOOLS[0];
    active = t; st.set('tool', t.id); t.frame = null; t.key = null;
    Array.prototype.forEach.call(nav.querySelectorAll('[data-t]'), function (b) { b.classList.toggle('on', b.dataset.t === t.id); });
    pane.style.opacity = 0; pane.innerHTML = ''; t.render(pane, t);
    requestAnimationFrame(function () { pane.style.transition = 'opacity .25s'; pane.style.opacity = 1; });
  }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (active && active.frame) active.frame(now || performance.now());
    if (!nav || (now | 0) % 4) return;
    TOOLS.forEach(function (t) { if (!t.live) return; var b = nav.querySelector('[data-t="' + t.id + '"] .live'); var v = t.live(); if (b.textContent !== v) b.textContent = v; });
  }
  // keys go to the active tool even when focus sits on the window itself
  doc.addEventListener('keydown', function (e) { if (sh.current() !== 'tools' || !active || !active.key) return; if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (active.key(e)) { e.preventDefault(); e.stopPropagation(); } }, true);
})(window.OASIS);
