/* NEON DRIVE classic · FEATURES+ (p72) · plain script, loaded after army-base.js; js/game.js is unchanged. Original code only.
   1. Warden cannon: while driving the Warden MBT, ENTER fires a shell (2.4 s reload). It flies in an arc, explodes on a car, a building or the ground,
      wrecks vehicles in the blast, kills pedestrians caught in it and raises the wanted level. Uses the game's own dmgAI / wreck / fxBurst / sfx / crime.
   2. Achievements: ten goals tracked in the background, a toast when one unlocks, and a small ACHIEVEMENTS button that opens the list.
      No cash or credits are awarded (the economy is deliberately untouched). Progress is saved in localStorage 'nd_plus'.
   Everything is wrapped in try/catch: if a game internal is missing the script logs a warning and the game runs unchanged. */
(()=>{try{
 if(typeof dzTick==='undefined'||typeof AI==='undefined'||typeof POL==='undefined'||typeof PED==='undefined'||typeof wreck!=='function'||typeof dmgAI!=='function'||typeof fxBurst!=='function'||typeof crime!=='function'||typeof sc==='undefined'){console.warn('[plus] skipped: game internals missing');return}
 const T3=THREE,G=9.8;
 const S=(()=>{const d={sh:0,kills:0,dist:0,top:0,army:0,warden:0,recon:0,ach:{}};try{Object.assign(d,JSON.parse(localStorage.getItem('nd_plus')||'{}'))}catch(e){}if(!d.ach)d.ach={};return d})();
 let dirty=0,saveT=0;const save=()=>{try{localStorage.setItem('nd_plus',JSON.stringify(S))}catch(e){}dirty=0};
 const ok=()=>typeof run!=='undefined'&&run&&!(typeof inShop!=='undefined'&&inShop);
 const driving=()=>ok()&&!onFoot&&typeof ci!=='undefined'&&CARS[ci];
 const isWarden=()=>driving()&&CARS[ci][0]==='Warden MBT';
 const gy=()=>(typeof TER!=='undefined'&&TER.cy)||0;
 // ---------------------------------------------------------------- 1. cannon
 const shells=[],fxs=[];let cd=0,hudT=0;
 const shellG=new T3.CylinderGeometry(.13,.13,1.5,8).rotateX(Math.PI/2),shellM=new T3.MeshBasicMaterial({color:0xffd070}),glowM=new T3.MeshBasicMaterial({color:0xff7a30,transparent:true,opacity:.55,blending:T3.AdditiveBlending,depthWrite:false}),glowG=new T3.SphereGeometry(.55,10,8);
 const flashM=()=>new T3.MeshBasicMaterial({color:0xffb050,transparent:true,opacity:.95,blending:T3.AdditiveBlending,depthWrite:false});
 const ringG=new T3.RingGeometry(.9,1.0,40).rotateX(-Math.PI/2);
 const hud=document.createElement('div');hud.style.cssText='position:fixed;left:50%;bottom:118px;transform:translateX(-50%);padding:6px 16px;border-radius:10px;font:700 13px/1.2 system-ui,sans-serif;letter-spacing:.08em;color:#e8ffd8;background:rgba(12,22,10,.72);border:1px solid #7cff4a;z-index:30;display:none;pointer-events:none';
 document.body.appendChild(hud);
 const fire=()=>{
  if(cd>0||!isWarden()||pl.dead||(typeof uiOpen!=='undefined'&&uiOpen))return;
  const fx=Math.sin(pl.h),fz=-Math.cos(pl.h),y0=gy()+2.25,x0=pl.x+fx*5.6,z0=pl.z+fz*5.6;
  const m=new T3.Mesh(shellG,shellM),g=new T3.Mesh(glowG,glowM);m.add(g);m.position.set(x0,y0,z0);sc.add(m);
  shells.push({m,x:x0,y:y0,z:z0,vx:fx*170,vy:2.5,vz:fz*170,t:0});
  cd=2.4;S.sh++;dirty=1;
  fxBurst('fire',x0,y0,z0,4);fxBurst('smoke',x0,y0-.2,z0,5);try{sfx('boom',.7,x0,z0)}catch(e){}
  pl.v=Math.max(-8,pl.v-2.5);                                    // recoil
  try{crime(30);window.__wit&&window.__wit.known()}catch(e){}};
 addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.repeat&&!/INPUT|SELECT|TEXTAREA/.test((document.activeElement||{}).tagName||''))fire()});
 const flash=(x,y,z)=>{const m=new T3.Mesh(new T3.SphereGeometry(1,14,10),flashM());m.position.set(x,Math.max(y,.6),z);sc.add(m);
  const r=new T3.Mesh(ringG,flashM());r.position.set(x,.15,z);sc.add(r);fxs.push({m,r,t:0})};
 const explode=(x,y,z,tgt)=>{
  flash(x,y,z);fxBurst('fire',x,Math.max(.8,y),z,16);fxBurst('smoke',x,Math.max(.8,y),z,12);fxBurst('spark',x,Math.max(.8,y),z,12);
  try{sfx('boom',1.6,x,z);sfx('boom',1.2,x,z)}catch(e){}
  const R=11;let hit=0;
  const dmg=(c,n)=>{const was=c.wr;dmgAI(c,n,0,-2);if(!c.wr&&(c.dm??100)<=0)wreck(c);if(!was&&c.wr){hit++;S.kills++;dirty=1}};
  if(tgt&&tgt.m&&!tgt.wr&&!tgt.pol)dmg(tgt,320);   // direct hit
  const near=(o)=>{const d=Math.hypot(o.x-x,o.z-z);return d<R?d:-1};
  for(const list of[AI,ABN,(window.__wp&&window.__wp.units)||[]]){for(const c of list){if(!c||!c.m||c.wr||c.x>9e4)continue;const d=near(c);if(d<0)continue;
   dmg(c,160*(1-d/R)+40)}}
  for(const c of POL){if(!c.on||c.x>9e4)continue;const d=near(c);if(d<0)continue;c.hp=(c.hp??4)-4*(1-d/R)-.6;if(c.hp<=0){c.on=0;c.m.visible=false;c.x=1e5;msg('COP DOWN','#ff7a1a');hit++;S.kills++;dirty=1;crime(150)}}
  PED.forEach((p,i)=>{if(i<150&&!p.dead&&!p.cm&&Math.hypot(p.x-x,p.z-z)<R*.8){p.dead=12;}});
  const dp=Math.hypot(pl.x-x,pl.z-z);if(dp<R&&!onFoot){try{carHit(10*(1-dp/R),0,-2)}catch(e){}}
  try{crime(160);window.__wit&&window.__wit.known()}catch(e){}
  if(hit)msg('DIRECT HIT  ×'+hit,'#ffd24a')};
 const stepShells=dt=>{
  for(let i=shells.length-1;i>=0;i--){const s=shells[i];let done=0;const n=4;if(!s.tg)s.tg=null;
   for(let k=0;k<n&&!done;k++){const h=dt/n;s.t+=h;s.vy-=G*h;s.x+=s.vx*h;s.y+=s.vy*h;s.z+=s.vz*h;
    if(s.y<.25){done=1}else if(s.y<24&&typeof blkd==='function'&&blkd(s.x,s.z)){done=1}
    else{for(const c of AI.concat(ABN,POL,(window.__wp&&window.__wp.units)||[])){if(!c||!c.m||c.wr||c.x>9e4||(c.pol&&!c.on))continue;if(Math.abs(c.x-s.x)<3&&Math.abs(c.z-s.z)<3&&s.y<3.6){done=1;s.tg=c;break}}}
    if(s.t>2.6)done=2}
   s.m.position.set(s.x,s.y,s.z);s.m.lookAt(s.x+s.vx,s.y+s.vy,s.z+s.vz);
   if(!done&&((s.t*30)|0)!==(((s.t-dt)*30)|0))fxBurst('smoke',s.x,s.y,s.z,1);
   if(done){sc.remove(s.m);shells.splice(i,1);if(done===1)explode(s.x,Math.max(s.y,.4),s.z,s.tg)}}
  for(let i=fxs.length-1;i>=0;i--){const f=fxs[i];f.t+=dt;const u=f.t/.55;
   f.m.scale.setScalar(1+u*13);f.m.material.opacity=Math.max(0,.95*(1-u));f.r.scale.setScalar(1+u*24);f.r.material.opacity=Math.max(0,.8*(1-u));
   if(u>=1){sc.remove(f.m);sc.remove(f.r);f.m.material.dispose();f.r.material.dispose();f.m.geometry.dispose();fxs.splice(i,1)}}};
 // ---------------------------------------------------------------- 2. achievements
 const AC_=[
  ['base','Off the Grid','Drive into the army base.',()=>S.army],
  ['warden','Heavy Metal','Get behind the wheel of a Warden MBT.',()=>S.warden],
  ['recon','Scout Ahead','Drive a Ranger Recon.',()=>S.recon],
  ['dist','Long Haul','Drive 10 km in total.',()=>S.dist>=10000],
  ['speed','Need for Speed','Reach 200 km/h.',()=>S.top>=55.5],
  ['sh10','Thunder','Fire 10 cannon shells.',()=>S.sh>=10],
  ['kills','Demolition Crew','Wreck 5 vehicles with the cannon.',()=>S.kills>=5],
  ['cash','Pocket Change','Hold $5,000 at once.',()=>typeof cash!=='undefined'&&cash>=5000],
  ['heat','Wanted','Reach 3 wanted stars.',()=>typeof heat!=='undefined'&&heat>=3]];
 const btn=document.createElement('button'),pan=document.createElement('div');
 btn.style.cssText='position:fixed;left:14px;top:96px;z-index:30;font:700 11px/1 system-ui,sans-serif;letter-spacing:.1em;color:#ffd24a;background:rgba(20,14,36,.78);border:1px solid #ffd24a;border-radius:999px;padding:6px 12px;cursor:pointer;display:none';
 pan.style.cssText='position:fixed;left:14px;top:126px;z-index:31;width:min(340px,calc(100vw - 28px));max-height:60vh;overflow:auto;background:rgba(10,6,22,.94);border:1px solid #ffd24a;border-radius:12px;padding:12px 14px;color:#efe9ff;font:13px/1.4 system-ui,sans-serif;display:none';
 const lab=()=>{const n=AC_.filter(a=>S.ach[a[0]]).length;btn.textContent='ACHIEVEMENTS '+n+'/'+AC_.length};
 const draw=()=>{pan.innerHTML='<div style="font:700 12px system-ui;letter-spacing:.14em;color:#ffd24a;margin-bottom:8px">ACHIEVEMENTS</div>'+AC_.map(a=>{const d=S.ach[a[0]];return '<div style="padding:6px 0;border-top:1px solid #2b1c52;opacity:'+(d?1:.55)+'"><b style="color:'+(d?'#ffd24a':'#a79bd0')+'">'+(d?'★ ':'☆ ')+a[1]+'</b><br><span style="color:#a79bd0">'+a[2]+'</span></div>'}).join('')+'<div style="margin-top:8px;color:#a79bd0;font-size:11px">Distance '+(S.dist/1000).toFixed(1)+' km · top speed '+Math.round(S.top*3.6)+' km/h · shells '+S.sh+' · wrecks '+S.kills+'</div>'};
 btn.onclick=()=>{const o=pan.style.display==='none';pan.style.display=o?'block':'none';if(o)draw()};
 document.body.appendChild(btn);document.body.appendChild(pan);lab();
 let chkT=0;
 const check=()=>{for(const a of AC_){if(!S.ach[a[0]]&&a[3]()){S.ach[a[0]]=1;dirty=1;lab();if(pan.style.display!=='none')draw();try{msg('🏆 ACHIEVEMENT  '+a[1]+' — '+a[2],'#ffd24a')}catch(e){}}}};
 // ---------------------------------------------------------------- per frame
 dzTick.push((dt,t)=>{try{
  if(cd>0)cd-=dt;stepShells(dt);
  const on=ok();btn.style.display=on?'block':'none';if(!on&&pan.style.display!=='none')pan.style.display='none';
  const w=isWarden();hud.style.display=w?'block':'none';if(w){hudT-=dt;if(hudT<=0){hudT=.1;hud.textContent=cd>0?'WARDEN CANNON · RELOADING '+cd.toFixed(1)+'s':'WARDEN CANNON READY · [ENTER] FIRE'}}
  if(!on)return;
  if(driving()){S.dist+=Math.abs(pl.v)*dt;S.top=Math.max(S.top,Math.abs(pl.v));const nm=CARS[ci][0];if(nm==='Warden MBT'&&!S.warden){S.warden=1;dirty=1}if(nm==='Ranger Recon'&&!S.recon){S.recon=1;dirty=1}}
  if(pl.x>2060&&pl.x<2340&&pl.z>310&&pl.z<550&&!S.army){S.army=1;dirty=1}
  chkT-=dt;if(chkT<=0){chkT=.6;check()}
  saveT-=dt;if(saveT<=0){saveT=15;if(dirty)save()}}catch(e){}});
 addEventListener('beforeunload',()=>{if(dirty)save()});
 window.__plus={S,shells,fxs,AC:AC_,lab};
 console.log('[plus] Warden cannon + achievements ready');
}catch(e){console.warn('[plus] disabled:',e)}})();
