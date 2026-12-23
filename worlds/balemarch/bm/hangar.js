/* =====================================================================================
   BATTLE WORLD · hangar: pick what answers when you press X. The colossus is yours for free;
   the others are bought with OASIS Credits, here or in the O-Store (same list, same receipt).
     BM.Hangar.open(done) · BM.Hangar.owned(id) · BM.Hangar.mine() -> ids you may call
   ===================================================================================== */
(function () {
  'use strict';
  var BM = window.BM, W = OASIS.wallet, esc = OASIS.util.esc, el = null, done = null, sure = null, H = BM.Hangar = { on: false, pick: 'colossus' };
  var ORDER = ['colossus', 'stormhart', 'galefin', 'loomstrider', 'cinderwing', 'rimewing', 'irontide'];
  H.owned = function (id) { return id === 'colossus' || !!(BM.FIGHTERS[id] && W.has('fighter:' + id)); };
  H.mine = function () { return ORDER.filter(H.owned); };
  H.buy = function (id) { var f = BM.FIGHTERS[id]; if (!f || H.owned(id)) return false; return !!W.spend(f.price, 'Fighter: ' + f.name, 'balemarch', 'fighter:' + id); };
  H.set = function (id) { if (!H.owned(id)) return; H.pick = id; if (H.onPick) H.onPick(id); };
  function bar(n, v) { return '<span><small>' + n + '</small><i><u style="width:' + v * 10 + '%"></u></i></span>'; }
  function draw() {
    var bal = W.balance(); el.innerHTML = '<div class="box"><header><div><small>The hangar</small><h2>What answers when you call?</h2></div><p><b>' + bal.toLocaleString('en-IN') + '</b> OASIS Credits</p></header><div class="bays">' + ORDER.map(function (id) {
      var f = BM.FIGHTERS[id], own = H.owned(id), sel = H.pick === id, lack = f.price - bal, act = sel ? 'Ready to call' : own ? 'Choose' : sure === id ? 'Yes, buy for ' + f.price.toLocaleString('en-IN') + ' OC' : lack > 0 ? lack.toLocaleString('en-IN') + ' OC short' : 'Buy · ' + f.price.toLocaleString('en-IN') + ' OC';
      return '<article class="' + (sel ? 'sel' : '') + (own ? '' : ' locked') + '"><div class="pic"><img alt="" src="art/' + id + '.jpg"></div><h3>' + esc(f.name) + '</h3><small>' + esc(f.tag) + '</small><p>' + esc(f.desc) + '</p><div class="stats">' + bar('Power', f.stats.power) + bar('Speed', f.stats.speed) + bar('Armour', f.stats.armour) + '</div><em>' + f.moves.map(esc).join(' · ') + '</em><button data-id="' + id + '"' + (sel || !own && lack > 0 ? ' disabled' : '') + ' class="' + (own ? '' : 'buy') + '">' + act + '</button></article>';
    }).join('') + '</div><footer><span>Yours for good once bought. Credits are play money earned in OASIS worlds. Everything here is also in the O-Store.</span><button data-x>Done</button></footer></div>';
  }
  H.open = function (cb) {
    if (!el) { el = document.createElement('div'); el.className = 'bm-hangar'; document.getElementById('bm').appendChild(el);
      el.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b || b.disabled) return; if (b.hasAttribute('data-x')) { H.close(); return; } var id = b.dataset.id, A = OASIS.Kit.audio; if (H.owned(id)) { sure = null; H.set(id); A.tone(420, 0.06, { type: 'square', vol: 0.05 }); } else if (sure !== id) sure = id; else { sure = null; if (H.buy(id)) { H.set(id); A.success(); BM.roar(BM.FIGHTERS[id].voice, 0.7); OASIS.Kit.hud.toast('<b>' + esc(BM.FIGHTERS[id].name) + '</b> is yours', 'good'); } } var y = el.firstChild.scrollTop; draw(); el.firstChild.scrollTop = y; }); }
    done = cb; sure = null; H.on = true; draw(); el.classList.add('on');
  };
  H.close = function () { if (!H.on) return; H.on = false; el.classList.remove('on'); var f = done; done = null; if (f) f(); };
  /* the O-Store can ask for one it has just sold: a note that is good for three minutes */
  H.fromStore = function () { try { var n = JSON.parse(sessionStorage.getItem('oasis.use') || 'null'); if (n && n.world === 'balemarch' && Date.now() - n.at < 180000) { sessionStorage.removeItem('oasis.use'); var id = String(n.id).replace('fighter:', ''); if (BM.FIGHTERS[id] && H.owned(id)) { H.set(id); return id; } } } catch (e) {} return null; };
})();
