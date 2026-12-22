/* TEMPLATE · copy this folder to worlds/<your-id>/, edit, then add to OASIS.html:
     <script src="worlds/<your-id>/world.js"></script>
   Make it playable by adding play.html next to this file and setting status:'playable', entry:'worlds/<your-id>/play.html'.
   Your play.html should load os/js/core.js and os/js/wallet.js (see worlds/neon-city/play.html) so it shares
   the player's settings and OASIS Credits. */
OASIS.registerWorld({
  id: 'my-world', order: 50, name: 'MY WORLD', status: 'coming-soon',
  genre: 'Genre · Genre',
  tagline: 'One line that makes people want to go there.',
  palette: ['#101018', '#ffffff', '#88ccff'],
  art: function (ctx, w, h) { ctx.fillStyle = '#223'; ctx.fillRect(0, 0, w, h); }
});
