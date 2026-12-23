/* OASIS CITY · shared saves. Neon Drive Classic and OASIS CITY share one save ('nd'), but this city adds 47 vehicles (id 402 and up) that Neon Drive Classic
   does not know: an owned one in the save would stop Neon Drive Classic from starting. So the shared save only ever holds vehicles both cities know,
   and the extra ones live in 'oc_extra'. On start they are handed to js/save-guard.js (key 'nd_ext'), which puts them back after all add-ons ran.
   Loaded twice: before js/save-guard.js, and once more after everything. */
(function () {
  'use strict'; var FIRST = 402, W = window;
  function read(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function write(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function big(i) { return typeof i === 'number' && i >= FIRST; }
  if (!W.__ocSave) {
    var S = W.__ocSave = { left: [] }, x = read('oc_extra'), g = read('nd_ext') || { own: [], gar: [] }; if (!x) return;
    (x.own || []).forEach(function (i) { if (g.own.indexOf(i) < 0) g.own.push(i); });
    if (!g.gar.length) g.gar = x.gar || []; S.gar = g.gar.slice(); write('nd_ext', g); return;
  }
  S = W.__ocSave; if (typeof save !== 'function') return;
  // garage already full of other cars: keep the ones that did not fit for next time
  var have = GAR.list.map(function (q) { return q.i + ':' + q.dm; }); S.left = (S.gar || []).filter(function (q) { var k = have.indexOf(q.i + ':' + q.dm); if (k < 0) return true; have.splice(k, 1); return false; });
  function split() {
    var d = read('nd'); if (!d) return; var own = d.own || [], gar = d.gar || [];
    if (!write('oc_extra', { own: own.filter(big).concat(S.own || []).filter(function (v, i, a) { return a.indexOf(v) === i; }), gar: gar.filter(function (q) { return q && big(q.i); }).concat(S.left) })) return;
    S.own = own.filter(big).concat(S.own || []);
    if (own.some(big) || gar.some(function (q) { return q && big(q.i); })) { d.own = own.filter(function (i) { return !big(i); }); d.gar = gar.filter(function (q) { return !(q && big(q.i)); }); write('nd', d); }
  }
  var s0 = save; save = function () { var r = s0.apply(this, arguments); split(); return r; };
  W.addEventListener('pagehide', function () { try { save(); } catch (e) {} }); save();
})();
