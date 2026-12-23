/* NEON DRIVE classic · SAVE GUARD (0.5.6-dev). Fixes "NEON DRIVE could not start: Cannot read properties of undefined (reading '8') at PRICE".
   Cause: js/game.js knows 402 vehicles. The add-on scripts (army base, CARS+, KITS+) append more AFTER it, but game.js reads the saved game while it loads and
   calls PRICE() for every owned vehicle, so a save that owns any added vehicle (id >= 402) crashed the game at start-up.
   Fix without touching game.js: this script is loaded twice. BEFORE game.js it moves owned/garage ids >= 402 out of the 'nd' save into a stash ('nd_ext');
   AFTER the last vehicle add-on it puts them back (owned set, garage) and refreshes the menu. The stash is only cleared once the ids are restored, and is merged
   (never overwritten) if a start-up is interrupted, so no owned vehicle is lost. */
(()=>{try{
 const BASE=402,KEY='nd',EX='nd_ext',rd=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}},wr=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
 if(!window.__sg){const S=window.__sg={moved:0,restored:0};
  const d=rd(KEY);if(!d||typeof d!=='object')return;
  const own=Array.isArray(d.own)?d.own:[],gar=Array.isArray(d.gar)?d.gar:[];
  const eo=own.filter(i=>typeof i==='number'&&i>=BASE),eg=gar.filter(q=>q&&typeof q.i==='number'&&q.i>=BASE);
  if(!eo.length&&!eg.length)return;
  const old=rd(EX)||{own:[],gar:[]};const mo=[...new Set([...(old.own||[]),...eo])];const mg=[...(old.gar||[])];for(const q of eg)if(!mg.some(r=>r.i===q.i))mg.push(q);
  wr(EX,{own:mo,gar:mg});d.own=own.filter(i=>!(typeof i==='number'&&i>=BASE));d.gar=gar.filter(q=>!(q&&typeof q.i==='number'&&q.i>=BASE));wr(KEY,d);S.moved=eo.length+eg.length;return}
 // second load: put them back (CARS now has all vehicles)
 const S=window.__sg,x=rd(EX);if(!x)return;
 let n=0;try{for(const i of (x.own||[]))if(CARS[i]){OWN.add(i);n++}
  for(const q of (x.gar||[]))if(CARS[q.i]&&GAR.list.length<8&&!GAR.list.some(r=>r.i===q.i&&r.dm===q.dm)){GAR.list.push({i:q.i|0,dm:Math.max(1,Math.min(100,+q.dm||100))});n++}
  try{save()}catch(e){}try{refreshMenu()}catch(e){}
  try{localStorage.removeItem(EX)}catch(e){}S.restored=n}catch(e){console.warn('[save-guard] restore failed, stash kept',e)}
}catch(e){}})();
