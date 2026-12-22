/* =====================================================================================
   THE HOME SCREEN, ALIVE  ·  what is happening in the world you are looking at, before you go
   Adds to os/js/ui.js without changing it: a live line under the focused world, the state of a world
   (event, meters, your standing, who is there) when you open its card, and the last thing you saw there
   as the picture behind it. Also the "Watch the opening" button in Settings.
   Load after os/js/ui.js, os/universe/gateway.js.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var ui = OASIS.ui, U = OASIS.universe, T = OASIS.traveller; if (!ui || !U || !T) return;
  var esc = OASIS.util.esc, $ = function (s, r) { return (r || document).querySelector(s); }, list = [], cur = null, line = null;
  function known(id) { id = U.canon(id); return U.WORLDS[id] ? id : null; }
  function hrs(h) { return h < 1 ? 'under an hour' : h < 24 ? Math.round(h) + (Math.round(h) === 1 ? ' hour' : ' hours') : Math.round(h / 24) + (Math.round(h / 24) === 1 ? ' day' : ' days'); }

  var QUIET = {                                     // what to say about a world between events
    steady: 'Nothing out of the ordinary tonight, which is its own kind of news.', thriving: 'Full tables, open shutters, and nobody quite willing to say it out loud in case it stops.', 'at peace': 'You could leave a door open here. Several people have.',
    'full of omens': 'Nothing has happened yet. Everyone is looking up anyway.', uneasy: 'Quiet, but the kind of quiet people keep checking on.', 'restless and rich': 'Plenty of money and not much sleep. Something is going to be started by somebody.',
    struggling: 'It has been a thin week. A little help would go further than usual.', 'at breaking point': 'One more bad night will do it. One good one might, too.'
  };

  /* ---------- the live line under the focused world */
  function paint() {
    var tag = $('.info .tag'); if (!tag) return;
    if (!line) { line = document.createElement('button'); line.className = 'live-line'; line.type = 'button'; tag.parentNode.insertBefore(line, tag.nextSibling); line.addEventListener('click', function () { if (cur && OASIS.Atlas && OASIS.shell) { OASIS.shell.open('atlas'); setTimeout(function () { OASIS.Atlas.choose(cur); }, 500); } }); }
    var id = cur, s = id && U.world(id); line.hidden = !s; if (!s) return;
    var n = U.residents(id).length, ev = s.event;
    line.className = 'live-line' + (ev ? ev.good ? ' good' : ' bad' : ''); line.title = 'Open in the Atlas';
    line.innerHTML = '<i></i><b>' + esc(ev ? ev.title : s.mood.charAt(0).toUpperCase() + s.mood.slice(1)) + '</b><span>' + (ev ? 'for ' + hrs(ev.left) + ' more' : n ? n + (n === 1 ? ' wayfarer' : ' wayfarers') + ' in town' : 'nobody new in town') + '</span>';
  }
  var setWorlds = ui.setWorlds, focus = ui.focus, reveal = ui.reveal, launch = ui.launch;
  ui.setWorlds = function (l) { list = l; setWorlds(l); };
  ui.focus = function (i) { focus(i); cur = list[i] ? known(list[i].id) : null; paint(); };
  OASIS.on('universe', paint); setInterval(paint, 60000);

  /* ---------- a world's card, opened */
  function meter(t, v) { return '<div><span>' + t + '</span><i><u style="width:' + Math.round(v) + '%"></u></i></div>'; }
  ui.reveal = function (world, canvas) {
    reveal(world, canvas);
    var r = $('.reveal'), old = r.querySelector('.live'); if (old) old.remove(); r.classList.remove('seen');
    var id = known(world.id); if (!id || world.status !== 'playable') return;
    var s = U.world(id), W = U.WORLDS[id], ev = s.event, who = U.residents(id), a = T.attune(id), hold = T.hold(id), shot = OASIS.views && OASIS.views.get(id);
    if (shot) { r.querySelector('.bg').style.backgroundImage = 'url(' + shot + ')'; r.classList.add('seen'); }
    var d = document.createElement('div'); d.className = 'live'; d.style.setProperty('--c', W.hue);
    d.innerHTML =
      '<div class="lv ' + (ev ? ev.good ? 'good' : 'bad' : '') + '"><b>' + esc(ev ? ev.title : 'It is ' + s.mood) + '</b><p>' + esc(ev ? ev.text : (QUIET[s.mood] || QUIET.steady)) + '</p>' + (ev ? '<small>For ' + hrs(ev.left) + ' more' + (ev.mods.bounty > 1 ? '. Deeds pay ' + Math.round((ev.mods.bounty - 1) * 100) + '% extra' : '') + '</small>' : '') + '</div>' +
      '<div class="lm">' + meter('Vigor', s.vigor) + meter('Peace', s.peace) + meter('Wonder', s.wonder) + '</div>' +
      '<div class="lw"><b>Your standing: ' + esc(T.rank(id).toLowerCase()) + '</b><p>' + (who.length ? esc(who[0].name) + ' ' + esc(who[0].line) + (who.length > 1 ? '. ' + (who.length - 1) + (who.length === 2 ? ' other wayfarer is' : ' other wayfarers are') + ' here too.' : '.') : 'No wayfarers here at the moment.') + '</p><small>' + Math.round(a * 100) + '% attuned' + (hold && hold.owned ? '. You keep ' + esc(hold.name) + ' here' : '') + '</small></div>';
    var c = r.querySelector('.content'); c.appendChild(d);
  };
  ui.launch = function (world) { var l = $('.reveal .live'); if (l) l.remove(); launch(world); };

  /* ---------- the opening, again */
  OASIS.watchOpening = function () { try { sessionStorage.setItem('oasis.opening.back', location.href.replace(/#.*$/, '')); sessionStorage.setItem('oasis.returning', '1'); } catch (e) {} location.href = 'os/opening/index.html'; };
  var P = $('#panel-settings');
  if (P) new MutationObserver(function () {
    var a = P.querySelector('#pers'); if (!a || P.querySelector('#op-again')) return; var f = document.createElement('div'); f.className = 'field'; f.innerHTML = '<label>The flight through every world</label><button class="btn-s" id="op-again" type="button">Watch the opening</button>'; a.closest('.field').after(f); f.querySelector('button').addEventListener('click', OASIS.watchOpening);
  }).observe(P, { childList: true });
})(window.OASIS);
