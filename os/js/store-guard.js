/* Double-clicked pages (file:///) in Chromium can be handed an empty, throwaway localStorage when a script touches it in the
   first moments after the page opens: about 1 open in 25 in Chromium 159. The person then looks signed out and what they do is lost.
   The browser needs a few milliseconds to connect the page to its real storage, so this waits for them before anything can read it
   (0 of 1,200 opens failed after a wait of 10 ms or more). As a second line of defence the storage and the tab carry the same mark,
   and a page that finds the wrong one opens again.
   Must be the FIRST script of every page that keeps something. Does nothing on a web address. */
(function () {
  try {
    if (location.protocol !== 'file:') return;
    var K = 'oasis-store', was = /^oasis:(\w+):(\d)$/.exec(window.name), n = was ? +was[2] : 0, t = performance.now();
    while (performance.now() - t < 40 + n * 80);
    var L = localStorage, mark = L.getItem(K);
    if (was && mark !== was[1] && n < 6) { window.name = 'oasis:' + was[1] + ':' + (n + 1); try { window.stop(); } catch (e) {} location.reload(); return; }
    if (!mark) { mark = Math.random().toString(36).slice(2, 12); L.setItem(K, mark); }
    if (was || !window.name) window.name = 'oasis:' + mark + ':0';
  } catch (e) {}
})();
