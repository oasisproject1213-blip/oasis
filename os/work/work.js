/* =====================================================================================
   WORK · the silver tray icon for O-Work, the OASIS work suite (O-Write, O-Sheets, O-Present, O-Canvas, O-Board, O-Plan).
   A click opens os/work/index.html in a full-screen layer. It is loaded the first time it's needed and
   then stays open behind OASIS, so closing it never loses your place. Loaded by OASIS.html only (over.js: the Toolbox opens over it).
     OASIS.work.open('write' | 'sheets' | 'present' | 'canvas' | 'board' | 'plan')   opens O-Work with a new, empty file
   Talks to the page with postMessage: { owork: 'ready'|'close' } from it, { owork: 'shown'|'hidden'|'cursor'|'new' } to it.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var sh = OASIS && OASIS.shell; if (!sh || !sh.home) return;
  var doc = document, frame = null, ready = false, want = null;
  var css = doc.createElement('link'); css.rel = 'stylesheet'; css.href = sh.base + 'os/work/work.css'; doc.head.appendChild(css);
  var ICON = '<svg viewBox="0 0 24 24"><path d="M13.5 4H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5.5"/><path d="M18.6 3.6a1.7 1.7 0 0 1 2.4 2.4l-7.5 7.5-3.2.8.8-3.2zM8.5 17h5"/></svg>';   // a page and a pencil (the toolbox next door is already a case)

  if (!OASIS.workOver) { var ov = doc.createElement('script'); ov.src = sh.base + 'os/work/over.js'; ov.onload = function () { if (OASIS.workOver) OASIS.workOver.hide = hide; }; doc.head.appendChild(ov); }   // the Toolbox opens over O-Work, not instead of it

  function tell(m) { if (ready) try { frame.contentWindow.postMessage(m, '*'); } catch (e) {} }
  function tray() { return doc.querySelector('#o-tray [data-app="work"]'); }
  function focus() { setTimeout(function () { if (sh.current() === 'work') try { frame.focus(); frame.contentWindow.focus(); tell({ owork: 'cursor' }); } catch (e) {} }, 60); }
  function hide() { if (OASIS.stage) OASIS.stage.paused = false; tell({ owork: 'hidden' }); }
  sh.app('work', {
    title: 'O-Work', kind: 'full',
    build: function (el, layer) {
      layer.classList.add('wk-layer'); frame = doc.createElement('iframe'); frame.title = 'O-Work'; frame.setAttribute('allow', 'clipboard-read; clipboard-write; fullscreen'); frame.src = sh.base + 'os/work/index.html'; el.appendChild(frame);
    },
    open: function () {
      if (OASIS.workOver && OASIS.workOver.back) return focus();
      setTimeout(function () { if (OASIS.stage && sh.current() === 'work') OASIS.stage.paused = true; }, 500);      // nothing to draw under a full-screen layer, and two moving skies are heavy
      tell({ owork: 'shown' }); focus();
    },
    close: function () { if (OASIS.workOver && OASIS.workOver.stays()) return; hide(); try { window.focus(); } catch (e) {} var t = tray(); if (t) t.focus({ preventScroll: true }); }
  });
  window.addEventListener('message', function (e) {
    if (!frame || e.source !== frame.contentWindow || !e.data) return;
    if (e.data.owork === 'close' && sh.current() === 'work') sh.close();
    if (e.data.owork === 'ready') { ready = true; if (want) tell({ owork: 'new', app: want }); want = null; }
  });

  /* same silver as its neighbours, before the small Personalise button */
  function addIcon() {
    var rail = doc.querySelector('#o-tray .o-rail'); if (!rail || rail.querySelector('[data-app="work"]')) return !!rail;
    var w = doc.createElement('div'); w.innerHTML = OASIS.metalIcon('o-big', ICON, 'O-Work', 'work', 1.5);
    rail.insertBefore(w.firstChild, rail.querySelector('[data-app="personalise"]')); return true;
  }
  if (!addIcon()) { var n = 0, t = setInterval(function () { if (addIcon() || ++n > 40) clearInterval(t); }, 250); }

  OASIS.work = { open: function (app) { if (app) { if (ready) tell({ owork: 'new', app: app }); else want = app; } sh.open('work'); }, close: function () { if (sh.current() === 'work') sh.close(); } };
})(window.OASIS);
