/* NEON DRIVE classic · CLEAN+ (p80) · plain script after drive-plus.js; js/game.js is unchanged. Original code only.
   Declutters the screen. Three HUD styles (Alt+H cycles, or the HUD button under the menu button; remembered in nd_hud):
     CLEAN (default): speed, speed limit, radar, compass, wanted stars, cash, mission line, prompts.
                      Everything else appears only when it matters: car condition when damaged, nitro bar when it is not full, safety score when it
                      changes, district / radio names for a few seconds after they change. The long controls line at the bottom is gone (press ? for a card).
                      Achievements / Story / Multiplayer buttons live behind one small menu button. Account/shop pills and the gear/codex icons dim until hovered.
     MINIMAL: only speed, radar, stars and mission/prompts.
     FULL:    the original HUD, untouched.
   Also tones down the blown-out headlight glare and the default bloom a little (CLEAN and MINIMAL only; the bloom slider still works).
   Nothing is removed from the game: every hidden element keeps updating, it is only hidden with CSS. */
(()=>{try{
 if(typeof dzTick==='undefined'){console.warn('[clean+] skipped: dzTick missing');return}
 const doc=document,$=id=>doc.getElementById(id),MODES=['clean','min','full'];
 let mode='clean';try{const m=localStorage.getItem('nd_hud');if(MODES.includes(m))mode=m}catch(e){}
 const css=doc.createElement('style');css.textContent=`
 body.hc #help,body.hm #help{display:none!important}
 body.hc #mode,body.hc #carn,body.hc #nt,body.hm #mode,body.hm #carn,body.hm #df,body.hm #nt,body.hm #sc,body.hm #hp,body.hm #am{display:none!important}
 body.hc #sc.cl-off,body.hc #hp.cl-off{display:none!important}
 body.hc #top,body.hm #top{gap:0 14px}
 body.hc #lvl{opacity:.7}
 body.hm #lvl,body.hm #cmp,body.hm #dsn,body.hm #rdi,body.hm #oasis-dock,body.hm #news{display:none!important}
 body.hc #gear,body.hc #cdxb,body.hc #clb,body.hc #oasis-dock,body.hm #gear,body.hm #cdxb,body.hm #clb{opacity:.4;transition:opacity .25s}
 body.hc #gear:hover,body.hc #cdxb:hover,body.hc #clb:hover,body.hc #oasis-dock:hover,body.hm #gear:hover,body.hm #cdxb:hover,body.hm #clb:hover{opacity:1}
 body.hc #cmp{opacity:.8}
 body.hc #dsn,body.hc #rdi,body.hc #nbx{transition:opacity .6s}
 body.hc .cl-pill,body.hm .cl-pill{visibility:hidden!important}
 body.hc.cl-open .cl-pill,body.hm.cl-open .cl-pill{visibility:visible!important}
 #cl-menu{position:fixed;left:14px;top:96px;z-index:31;padding:0 11px;height:25px;letter-spacing:.1em;display:none;align-items:center;justify-content:center;font:700 14px/1 system-ui,sans-serif;color:#efe9ff;background:rgba(20,14,36,.7);border:1px solid #6a5a9c;border-radius:999px;cursor:pointer;opacity:.7}
 #cl-menu:hover{opacity:1}
 body.hc #cl-menu,body.hm #cl-menu{display:flex}
 .cl-btn{position:fixed;top:96px;z-index:31;font:700 11px/1 system-ui,sans-serif;letter-spacing:.1em;color:#efe9ff;background:rgba(20,14,36,.78);border:1px solid #6a5a9c;border-radius:999px;padding:6px 12px;cursor:pointer;display:none}
 body.hc.cl-open .cl-btn,body.hm.cl-open .cl-btn{display:block}
 #cl-help{position:fixed;inset:0;z-index:70;display:none;align-items:center;justify-content:center;background:rgba(5,3,15,.82);padding:14px}
 #cl-help.on{display:flex}
 #cl-help .box{width:min(820px,100%);max-height:92vh;overflow:auto;background:rgba(10,6,28,.97);border:1px solid #00f0ff;border-radius:14px;padding:16px 20px;color:#efe9ff;font:13px/1.55 system-ui,sans-serif;box-shadow:0 0 30px rgba(0,240,255,.25)}
 #cl-help h3{margin:0 0 6px;font:800 12px Orbitron,system-ui,sans-serif;letter-spacing:.16em;color:#00f0ff}
 #cl-help .g{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px 22px;margin-top:10px}
 #cl-help b{display:inline-block;min-width:22px;text-align:center;padding:0 5px;margin-right:6px;border:1px solid #6a5a9c;border-radius:5px;color:#fcee0a;font:700 11px monospace}
 #cl-help .r{display:flex;align-items:baseline;margin:2px 0}
 #cl-help small{color:#8a86b8;display:block;margin-top:10px}
 `;doc.head.appendChild(css);
 // ---------------------------------------------------------------- controls card
 const help=doc.createElement('div');help.id='cl-help';
 const rows=(t,a)=>'<div><h3>'+t+'</h3>'+a.map(([k,d])=>'<div class="r"><b>'+k+'</b><span>'+d+'</span></div>').join('')+'</div>';
 help.innerHTML='<div class="box"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="font-size:14px">CONTROLS</h3><span style="color:#8a86b8;font-size:12px">press ? or Esc to close</span></div><div class="g">'+
  rows('DRIVING',[['W S','gas / brake and reverse'],['A D','steer (smaller angles at speed)'],['Space','handbrake: locks the rear, start a slide'],['Shift','tap for nitro, tap again in the green for PERFECT'],['H','horn'],['V','chase / first person / 2D map'],['C','change car'],['R','reset the car']])+
  rows('ON FOOT',[['W A S D','walk'],['Shift','run'],['Z','punch (near people / police)'],['Space','shoot (needs a gun)'],['Q','switch weapon'],['G','rob / mug'],['F','get out, hijack, enter shop, elevators, stairs, helicopters']])+
  rows('CITY',[['M','car market'],['K','skill tree / perks'],['L','codex'],['N','radio / next track'],['U','city pulse'],['P','photo mode'],['B','cinema camera'],['J','4K screenshot'],['Esc','menu']])+
  rows('SCREEN & ONLINE',[['Alt H','cycle HUD: clean / minimal / full'],['Alt D','driving style: original / realistic / sim'],['Alt M','multiplayer window'],['?','this card'],['☰','small button top left: achievements, story, multiplayer']])+
  '</div><small>Races: drive into a glowing ring and hold still. Helicopter: Space up, Shift down, Q/E strafe. Gamepad: left stick steer, RT gas, LT brake, A handbrake, X nitro (punch on foot), Y get out.</small></div>';
 doc.body.appendChild(help);
 const toggleHelp=on=>help.classList.toggle('on',on==null?!help.classList.contains('on'):on);
 help.addEventListener('click',e=>{if(e.target===help)toggleHelp(false)});
 // ---------------------------------------------------------------- buttons
 const mk=(txt,l,fn,cls)=>{const b=doc.createElement('button');b.className=cls||'cl-btn';b.textContent=txt;b.style.left=l+'px';b.onclick=fn;doc.body.appendChild(b);return b};
 const menu=mk('☰ MENU',14,()=>{doc.body.classList.toggle('cl-open');setTimeout(()=>{findPills();layout()},30)},'');menu.id='cl-menu';menu.setAttribute('aria-label','Menu');
 const bHud=mk('HUD: CLEAN',0,()=>cycle());const bDrv=mk('DRIVING: REALISTIC',0,()=>{try{window.__drv&&window.__drv.cyclePreset();lbl()}catch(e){}});const LAB={arcade:'ORIGINAL',balanced:'REALISTIC',sim:'SIM'};const dl=()=>window.__drv?(LAB[window.__drv.preset]||window.__drv.preset.toUpperCase()):'n/a';const lbl=()=>{bDrv.textContent='DRIVING: '+dl();try{syncRow()}catch(e){}};const bHelp=mk('CONTROLS ?',0,()=>toggleHelp());
 let pills=[];const findPills=()=>{pills=[...doc.querySelectorAll('button')].filter(b=>/^(ACHIEVEMENTS\b|STORY$|MULTIPLAYER\b|DAILY\b|RUSH\b)/.test(b.textContent.trim()));pills.forEach(b=>{if(!b.classList.contains('cl-pill')){b.classList.add('cl-pill');b.dataset.l0=b.style.left||''}})};
 const layout=()=>{ // put the pills to the right of the menu button
  let x=Math.ceil(menu.getBoundingClientRect().width||76)+22;const order=pills.slice().sort((a,b)=>(+a.dataset.l0.replace('px','')||0)-(+b.dataset.l0.replace('px','')||0));
  for(const b of order){b.style.left=x+'px';x+=Math.ceil(b.getBoundingClientRect().width||90)+8}
  bHud.style.left=x+'px';x+=Math.ceil(bHud.getBoundingClientRect().width||100)+8;bDrv.style.left=x+'px';x+=Math.ceil(bDrv.getBoundingClientRect().width||140)+8;bHelp.style.left=x+'px'};
 const restore=()=>pills.forEach(b=>{if(b.dataset.l0!==undefined)b.style.left=b.dataset.l0});
 // ---------------------------------------------------------------- modes
 const apply=()=>{const b=doc.body;b.classList.toggle('hc',mode==='clean');b.classList.toggle('hm',mode==='min');if(mode==='full'){b.classList.remove('cl-open');restore()}else{findPills();layout()}
  bHud.textContent='HUD: '+mode.toUpperCase();
    [['dsn'],['rdi'],['nbx']].forEach(([i])=>{const e=$(i);if(e&&mode==='full')e.style.opacity=''});
  const sc_=$('sc'),hp=$('hp');if(mode==='full'){sc_&&sc_.classList.remove('cl-off');hp&&hp.classList.remove('cl-off')}};
 const cycle=()=>{mode=MODES[(MODES.indexOf(mode)+1)%MODES.length];try{localStorage.setItem('nd_hud',mode)}catch(e){}apply();try{if(typeof msg==='function')msg('HUD: '+mode.toUpperCase(),'#00f0ff')}catch(e){}};
 addEventListener('keydown',e=>{
  const t=e.target&&e.target.tagName;if(t==='INPUT'||t==='TEXTAREA'||t==='SELECT')return;
  if(e.altKey&&(e.key==='h'||e.key==='H')){e.preventDefault();e.stopImmediatePropagation();cycle();return}
  if(e.altKey&&(e.key==='d'||e.key==='D')&&window.__drv){e.preventDefault();e.stopImmediatePropagation();const p=window.__drv.cyclePreset();lbl();try{if(typeof msg==='function')msg('DRIVING: '+dl(),'#00f0ff')}catch(x){}return}
  if(e.key==='?'||(e.key==='/'&&e.shiftKey)){e.preventDefault();toggleHelp();return}
  if(e.key==='Escape'&&help.classList.contains('on')){toggleHelp(false);e.stopImmediatePropagation()}
 },true);
 // driving style picker on the car-select screen (so the choice is visible before you start) and kept in sync with the menu button
 let rowBtns=[];const syncRow=()=>{rowBtns.forEach(([k,b])=>{const on=window.__drv&&window.__drv.preset===k;b.style.background=on?'#1b3a4a':'#140d28';b.style.borderColor=on?'#00f0ff':'#2b1c52';b.style.color=on?'#fff':'#a79bd0'})};
 try{const mc=$('mc');if(mc&&window.__drv&&!$('cl-drvrow')){const row=doc.createElement('div');row.id='cl-drvrow';row.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;margin:8px 0';
  const t=doc.createElement('span');t.textContent='DRIVING STYLE';t.style.cssText='font:700 11px system-ui,sans-serif;letter-spacing:.14em;color:#8a86b8;margin-right:4px';row.appendChild(t);
  [['arcade','ORIGINAL','the classic arcade handling'],['balanced','REALISTIC','gears, grip limits, slides'],['sim','SIM','realistic, less stability assist']].forEach(([k,txt,tip])=>{const b=doc.createElement('button');b.textContent=txt;b.title=tip;b.style.cssText='padding:6px 14px;border-radius:999px;border:1px solid #2b1c52;background:#140d28;color:#a79bd0;font:700 12px system-ui,sans-serif;cursor:pointer';b.onclick=ev=>{ev.stopPropagation();window.__drv.setPreset(k);lbl()};row.appendChild(b);rowBtns.push([k,b])});
  mc.parentNode.insertBefore(row,mc.nextSibling);syncRow()}}catch(e){}
 // one-time pointer to where things live (the clean HUD tucks them behind MENU)
 let hinted=false;
 // calmer defaults, once: lower bloom slider (the user can raise it again)
 try{if(!localStorage.getItem('nd_hud_init')){localStorage.setItem('nd_hud_init','1');const s=$('sbs');if(s&&mode!=='full'){s.value=.22;s.dispatchEvent(new Event('input'))}}}catch(e){}
 // ---------------------------------------------------------------- conditional elements (4 Hz)
 const watch={dsn:{t:'',u:0},rdi:{t:'',u:0},sc:{t:'',u:0},hp:{t:'',u:0}};let acc=0,n=0;
 dzTick.push((dt,t)=>{try{
  acc+=dt;if(acc<.25)return;const step=acc;acc=0;
  if(!hinted&&mode!=='full'&&typeof run!=='undefined'&&run){hinted=true;setTimeout(()=>{try{msg('Multiplayer, Story, Achievements: ☰ MENU (top left) · Alt+D driving style · Alt+H HUD · ? controls','#00f0ff')}catch(e){}},2500)}
  if(mode==='full'){apply.once||(apply.once=1);return}
  if(++n%20===1){findPills();layout()}
  // names that matter for a few seconds after they change
  for(const id of['dsn','rdi']){const e=$(id);if(!e)continue;const w=watch[id],tx=e.textContent;if(tx!==w.t){w.t=tx;w.u=4.5}w.u=Math.max(0,w.u-step);e.style.opacity=(w.u>0||e.matches(':hover'))?'':'0';e.style.pointerEvents=w.u>0||e.matches(':hover')?'':'none'}
  // safety score only when it changes
  if(mode==='clean'){
   const s=$('sc');if(s){const w=watch.sc,tx=s.textContent;if(tx!==w.t){if(w.t)w.u=5;w.t=tx}w.u=Math.max(0,w.u-step);s.classList.toggle('cl-off',w.u<=0)}
   const h=$('hp');if(h){const m=/(\d+)/.exec(h.textContent||'');const dmg=m&&+m[1]<100;h.classList.toggle('cl-off',!dmg)}
  }
  // nitro bar only when it is being used or is not full
  const nb=$('nbx');if(nb&&typeof pl!=='undefined'){const need=pl.nit<.995||pl.nbA||pl.bst;nb.style.opacity=need?'':'0'}
 }catch(e){if(!window.__clErr){window.__clErr=1;console.warn('[clean+] tick',e)}}});
 apply();try{lbl()}catch(e){}
 // headlight cone glare: the game rewrites its opacity every frame, so scale it just before drawing (remember our own value to avoid compounding)
 try{if(typeof tileCull==='function'&&typeof CONE!=='undefined'){const tc0=tileCull;let mine=-1;tileCull=function(){const r=tc0.apply(this,arguments);try{const m=CONE.material;if(mode==='full'){mine=-1;return r}if(m.opacity!==mine){const base=m.opacity;mine=base*.35;m.opacity=mine}}catch(e){}return r}}}catch(e){}
 window.__clean={get mode(){return mode},set mode(m){if(MODES.includes(m)){mode=m;apply()}},cycle,help:toggleHelp};
 console.log('[clean+] HUD style:',mode);
}catch(e){console.warn('[clean+] disabled:',e)}})();
