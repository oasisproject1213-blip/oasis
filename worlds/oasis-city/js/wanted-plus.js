/* NEON DRIVE classic · WANTED+ (p75) · plain script after features-plus.js; js/game.js is unchanged. Original code only.
   1. Six-star wanted level. The game's own system stops at 3 stars (cops + helicopters). While you stay at the 3-star cap, "pressure" builds
      (faster inside the army base). Pressure steps the level up:
        4★ roadblocks across the road ahead of you, each with a spike strip in front (hit one and your tyres are shredded: speed capped for ~10 s)
        5★ + a SWAT armoured carrier chases you (follows roads like the cops, rams, shoots, busts you if you stop beside it)
        6★ + two more SWAT carriers, an army Warden tank (artillery strikes: a red ring marks the target, it lands ~1.3 s later) and a Ranger Recon
      Break away (no unit within ~140 m) and the normal heat drain takes over; below 3 stars everything disappears.
   2. Army base heist: a terminal inside the base. Stay within 4 m for 6 s to breach it (the alarm raises you to 5 stars), then deliver the data core to the
      marked drop point within 5.5 minutes. The reward is street cred XP and an achievement. No cash or credits are awarded.
   The response vehicles reuse the game's own aiStep (road-following chase), mkc models, dmgAI/wreck, hurt, trace, fxBurst, sfx, carHit.
   Everything is wrapped in try/catch; if a game internal is missing the script logs a warning and the game runs unchanged. */
(()=>{try{
 const miss=[];for(const [n,f] of Object.entries({dzTick:()=>dzTick,AI:()=>AI,PED:()=>PED,ALL:()=>ALL,CARS:()=>CARS,mkc:()=>mkc,spawnP:()=>spawnP,aiStep:()=>aiStep,hitBoth:()=>hitBoth,dmgAI:()=>dmgAI,wreck:()=>wreck,
  fxBurst:()=>fxBurst,crime:()=>crime,carHit:()=>carHit,hurt:()=>hurt,POLICE:()=>POLICE,sc:()=>sc,pl:()=>pl,tileCull:()=>tileCull,hbSol:()=>hbSol,msg:()=>msg,sfx:()=>sfx,P:()=>P,R:()=>R,E:()=>E}))try{if(f()===undefined)miss.push(n)}catch(e){miss.push(n)}
 if(miss.length){console.warn('[wanted+] skipped, missing:',miss.join(','));return}
 const T3=THREE,rnd=Math.random;
 const ok=()=>typeof run!=='undefined'&&run&&!(typeof inShop!=='undefined'&&inShop)&&typeof S!=='undefined'&&S.pol;
 const D=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 // ---- persistent stats
 const W=(()=>{const d={max:0,heists:0,spike:0,kills:0};try{Object.assign(d,JSON.parse(localStorage.getItem('nd_wp')||'{}'))}catch(e){}return d})();
 const saveW=()=>{try{localStorage.setItem('nd_wp',JSON.stringify(W))}catch(e){}};
 // ---- state
 const units=[],bls=[],strikes=[],pool={};let pres=0,lvl=0,spT=3,rbT=8,spikeT=0,hlast=0,stT=0,warnT=0,saveT=10;
 const NAME={swat:'Bulwark APC',tank:'Warden MBT',recon:'Ranger Recon'},CR={swat:30,tank:21,recon:38};
 const carOf=k=>{if(k==='rb'||k==='cop')return POLICE;const i=CARS.findIndex(c=>c[0]===NAME[k]);return i>=0?CARS[i]:POLICE};
 const getM=k=>{const p=pool[k];if(p&&p.length)return p.pop();return mkc(carOf(k))};
 const dropU=(u,wrecked)=>{try{sc.remove(u.m)}catch(e){}const i=units.indexOf(u);if(i>=0)units.splice(i,1);const j=ALL.indexOf(u);if(j>=0)ALL.splice(j,1);
  if(!wrecked&&!u.wr){u.m.visible=false;(pool[u.kind]=pool[u.kind]||[]).push(u.m)}};
 const place=u=>{u.m.position.set(u.x,0,u.z);u.m.rotation.y=-u.h};
 const mkU=(kind,x,z,h)=>{const c=carOf(kind),m=getM(kind);m.visible=true;sc.add(m);
  const u={kind,c,m,pol:1,th:1,on:1,d:0,h:h||0,v:0,cr:CR[kind]||0,x:x??1e5,z:z??1e5,dm:100,last:'',wt:0,gt:1+rnd()*1.5,bt:0,cd:0};units.push(u);ALL.push(u);return u};
 const clearAll=()=>{for(const u of units.slice())dropU(u,u.wr);units.length=0;for(const b of bls){try{sc.remove(b.strip)}catch(e){}}bls.length=0;
  for(const s of strikes){try{sc.remove(s.ring);sc.remove(s.disc)}catch(e){}}strikes.length=0;pres=0;lvl=0;spikeT=0};
 // ---- materials / geometry (small, shared)
 const ringG=new T3.RingGeometry(.88,1,48).rotateX(-Math.PI/2),discG=new T3.CircleGeometry(1,40).rotateX(-Math.PI/2),sphG=new T3.SphereGeometry(1,14,10);
 const addM=(c,o)=>new T3.MeshBasicMaterial({color:c,transparent:true,opacity:o,blending:T3.AdditiveBlending,depthWrite:false});
 const stripTex=(()=>{const c=document.createElement('canvas');c.width=256;c.height=32;const g=c.getContext('2d');g.fillStyle='#14161c';g.fillRect(0,0,256,32);
  g.fillStyle='#9aa3b5';for(let i=0;i<16;i++){g.beginPath();g.moveTo(i*16+1,30);g.lineTo(i*16+8,3);g.lineTo(i*16+15,30);g.fill()}
  g.fillStyle='#ff3b3b';g.fillRect(0,0,256,3);const t=new T3.CanvasTexture(c);return t})();
 const stripMat=new T3.MeshBasicMaterial({map:stripTex});
 // ---- roadblocks
 const rdOff=v=>v-Math.round(v/P)*P;
 const placeRB=()=>{
  if(onFoot||Math.abs(pl.v)<7||bls.length>=2)return;
  const fx=Math.sin(pl.h),fz=-Math.cos(pl.h),alongZ=Math.abs(fz)>=Math.abs(fx),sg=alongZ?Math.sign(fz):Math.sign(fx);
  const cx=Math.round((alongZ?pl.x:pl.z)/P)*P;                       // road centre line
  if(Math.abs((alongZ?pl.x:pl.z)-cx)>R/2+2)return;
  const base=(alongZ?pl.z:pl.x)+sg*190,mid=Math.round((base-P/2)/P)*P+P/2;   // middle of a block, never on a junction
  const px=alongZ?cx:mid,pz=alongZ?mid:cx;
  if(Math.abs(px)>E-60||Math.abs(pz)>E-60)return;
  if(bls.some(b=>Math.hypot(b.x-px,b.z-pz)<120))return;
  const cars=[];const offs=[-5.2,0,5.2];
  for(const o of offs){const x=alongZ?px+o:px,z=alongZ?pz:pz+o;const u=mkU('rb',x,z,alongZ?Math.PI/2:0);u.rb=1;u.pol=0;u.cr=0;u.on=0;place(u);cars.push(u)}
  const sw=R+1,strip=new T3.Mesh(new T3.PlaneGeometry(sw,1.7).rotateX(-Math.PI/2),stripMat);
  const sx=alongZ?px:px-sg*10,sz=alongZ?pz-sg*10:pz;strip.position.set(sx,.06,sz);if(!alongZ)strip.rotation.y=Math.PI/2;sc.add(strip);
  bls.push({x:px,z:pz,sx,sz,alongZ,cars,strip,hit:0,t:0});
  try{msg('ROADBLOCK AHEAD','#ff5a5a')}catch(e){}};
 const stepRB=dt=>{
  for(let i=bls.length-1;i>=0;i--){const b=bls[i];b.t+=dt;const d=Math.hypot(b.x-pl.x,b.z-pl.z);
   const gone=lvl<4||d>380||(b.t>100&&d>130);
   if(gone){for(const u of b.cars)dropU(u,u.wr);sc.remove(b.strip);bls.splice(i,1);continue}
   for(const u of b.cars){if(u.x>9e4)continue;u.cd-=dt;const dx=pl.x-u.x,dz=pl.z-u.z,dd=Math.hypot(dx,dz);if(!onFoot&&dd<3.6&&dd>.01&&u.cd<=0){u.cd=.5;const imp=Math.abs(pl.v);pl.x+=dx/dd*(3.6-dd)*.6;pl.z+=dz/dd*(3.6-dd)*.6;try{hitBoth(u,dx,dz);if(!u.wr)dmgAI(u,imp*.5,0,-2)}catch(e){}pl.v*=.5}}
   // spike strip
   const aN=b.alongZ?pl.z:pl.x,aS=b.alongZ?b.sz:b.sx,lat=Math.abs(b.alongZ?pl.x-b.sx:pl.z-b.sz),cross=b.pa!==undefined&&(b.pa-aS)*(aN-aS)<=0&&Math.abs(b.pa-aN)<40;b.pa=aN;
   if(!b.hit&&!onFoot&&Math.abs(pl.v)>2.5){if(lat<R/2+.5&&(Math.abs(aN-aS)<1.2||cross)){
     b.hit=1;spikeT=11;pl.v*=.55;W.spike++;saveW();try{carHit(9,0,-2);msg('SPIKE STRIP — TYRES SHREDDED','#ff5a5a');sfx('hit',1.2,pl.x,pl.z)}catch(e){}}}}
  if(spikeT>0){spikeT-=dt;if(!onFoot){const cap=22;if(pl.v>cap)pl.v+=(cap-pl.v)*Math.min(1,3*dt);if(pl.v<-cap)pl.v+=(-cap-pl.v)*Math.min(1,3*dt);pl.h+=Math.sin(T*11)*.012*Math.min(1,Math.abs(pl.v)/10)}}};
 // ---- army strikes (telegraphed)
 const flashes=[];
 const strike=(x,z)=>{const ring=new T3.Mesh(ringG,addM(0xff2a2a,.9)),disc=new T3.Mesh(discG,addM(0xff2a2a,.18));
  ring.scale.setScalar(10);disc.scale.setScalar(10);ring.position.set(x,.2,z);disc.position.set(x,.18,z);sc.add(ring);sc.add(disc);strikes.push({x,z,t:0,ring,disc});
  if(warnT<=0){warnT=14;try{msg('INCOMING — MILITARY STRIKE','#ff3b3b')}catch(e){}}};
 const boom=(x,z)=>{
  try{fxBurst('fire',x,1,z,16);fxBurst('smoke',x,1,z,12);fxBurst('spark',x,1,z,12);sfx('boom',1.6,x,z);sfx('boom',1.2,x,z)}catch(e){}
  const m=new T3.Mesh(sphG,addM(0xffb050,.95));m.position.set(x,1,z);sc.add(m);flashes.push({m,t:0});
  const Rr=10,dp=Math.hypot(pl.x-x,pl.z-z);if(dp<Rr){try{if(onFoot)hurt(30*(1-dp/Rr)+8);else{carHit(60*(1-dp/Rr)+10,0,-2);pl.v*=.7;hurt(4)}}catch(e){}}
  for(const a of AI){if(!a.wr&&a.x<9e4&&Math.hypot(a.x-x,a.z-z)<Rr)try{dmgAI(a,120*(1-Math.hypot(a.x-x,a.z-z)/Rr)+25,0,-2)}catch(e){}}
  PED.forEach((p,i)=>{if(i<150&&!(p.dead>0)&&!p.cm&&Math.hypot(p.x-x,p.z-z)<Rr*.8)p.dead=12});
  for(const u of units){if(!u.wr&&u.kind!=='tank'&&Math.hypot(u.x-x,u.z-z)<Rr)try{dmgAI(u,120*(1-Math.hypot(u.x-x,u.z-z)/Rr)+25,0,-2)}catch(e){}}};
 const stepStrikes=dt=>{
  for(let i=strikes.length-1;i>=0;i--){const s=strikes[i];s.t+=dt;const k=Math.min(1,s.t/1.3),pul=.55+.45*Math.sin(s.t*26);
   s.ring.scale.setScalar(10*(1.15-.15*k));s.ring.material.opacity=.4+.5*pul;s.disc.material.opacity=.1+.25*k;
   if(s.t>=1.3){sc.remove(s.ring);sc.remove(s.disc);s.ring.material.dispose();s.disc.material.dispose();strikes.splice(i,1);boom(s.x,s.z)}}
  for(let i=flashes.length-1;i>=0;i--){const f=flashes[i];f.t+=dt;const u=f.t/.5;f.m.scale.setScalar(1+u*11);f.m.material.opacity=Math.max(0,.95*(1-u));if(u>=1){sc.remove(f.m);f.m.material.dispose();flashes.splice(i,1)}}};
 // ---- response units
 const want=()=>({swat:lvl>=6?2:lvl>=5?1:0,tank:lvl>=6?1:0,recon:lvl>=6?1:0});
 const stepUnits=dt=>{
  const w=want(),cnt={swat:0,tank:0,recon:0};
  for(const u of units){if(u.rb)continue;if(!u.wr)cnt[u.kind]++}
  spT-=dt;
  if(spT<=0){for(const k of['swat','tank','recon']){if(cnt[k]<w[k]){const u=mkU(k);try{spawnP(u)}catch(e){}{const off=-20*(units.length-1);u.x+=DX[u.d]*off;u.z+=DZ[u.d]*off}u.cr=CR[k];u.on=1;u.m.visible=true;place(u);spT=k==='swat'?2.5:5;cnt[k]++;break}}if(spT<=0)spT=1.5}
  for(let i=units.length-1;i>=0;i--){const u=units[i];if(u.rb)continue;const d=D(u,pl);
   if(u.wr){u.wt+=dt;u.v=0;if(!u.cnt){u.cnt=1;W.kills++;saveW();try{crime(60);msg((u.kind==='tank'?'WARDEN TANK':u.kind==='recon'?'RECON':'SWAT CARRIER')+' DOWN','#ffd24a')}catch(e){}}
    if(u.wt>40&&d>50){dropU(u,1);continue}}
   else{
    if((u.dm??100)<=0&&!u.wr){try{wreck(u)}catch(e){}}
    try{aiStep(u,dt)}catch(e){}u.cd-=dt;
    // ramming
    const dx=pl.x-u.x,dz=pl.z-u.z;const rad=u.kind==='swat'?4.8:u.kind==='tank'?5.2:4.2;
    if(!onFoot&&d<rad&&d>.01&&u.cd<=0){u.cd=.5;const imp=Math.abs(pl.v)+Math.abs(u.v);pl.x+=dx/d*(rad-d)*.5;pl.z+=dz/d*(rad-d)*.5;try{hitBoth(u,dx,dz);dmgAI(u,imp*(u.kind==='tank'?.25:.55),0,-2)}catch(e){}pl.v*=.7;u.v*=.6}
    // shooting (SWAT and Recon)
    if(u.kind!=='tank'){u.gt-=dt;if(u.gt<=0&&d<46){u.gt=1.1+rnd()*1.2;try{trace(u.x,1.7,u.z,pl.x+(rnd()-.5)*2,1.2,pl.z+(rnd()-.5)*2);gun(.1);if(rnd()<(Math.abs(pl.v)>18?.16:.42))hurt(u.kind==='swat'?6:4)}catch(e){}}}
    // artillery
    else{u.gt-=dt;if(u.gt<=0&&d>22&&d<150){u.gt=5.5+rnd()*2;const lead=Math.min(1.1,d/120);strike(pl.x+Math.sin(pl.h)*pl.v*lead,pl.z-Math.cos(pl.h)*pl.v*lead)}}
    // bust: stopped right beside an armoured unit
    if(!onFoot&&d<rad+2.5&&Math.abs(pl.v)<4&&u.kind!=='recon'){u.bt+=dt;if(u.bt>2.2){u.bt=0;try{bust()}catch(e){}return}}else u.bt=Math.max(0,u.bt-dt)}
   place(u);
   // leave rules
   if(!u.wr&&((lvl<5&&u.kind!=='rb'&&((u.lv=(u.lv||0)+dt)>25&&d>60))||d>420)){dropU(u,0)}}
 };
 // ---- pressure / level
 const inBase=()=>pl.x>2040&&pl.x<2360&&pl.z>290&&pl.z<570;
 const updateLevel=dt=>{
  if(heat>=3.5)pres+=dt*(inBase()?3:1);else if(heat>=3){}else pres=Math.max(0,pres-dt*(heat<1?25:5));
  const L=heat>=3?3+(pres>=35)+(pres>=80)+(pres>=140):(heat|0);
  if(L!==lvl){const up=L>lvl;lvl=L;if(up&&lvl>=4){try{msg(lvl+' STARS — '+(lvl===4?'ROADBLOCKS':lvl===5?'SWAT DEPLOYED':'ARMY DEPLOYED'),'#ff3b3b')}catch(e){}}if(lvl>W.max){W.max=lvl;saveW()}}
  // hold the wanted level while a response unit is close, so it has to be shaken off
  if(lvl>=4&&units.some(u=>!u.rb&&!u.wr&&D(u,pl)<140))heat=Math.max(heat,3.55)};
 // ---- HUD (stars)
 const stEl=document.getElementById('st');let stCol=null;
 const hud=document.createElement('div');hud.style.cssText='position:fixed;right:10px;top:96px;z-index:30;max-width:230px;padding:6px 10px;border-radius:10px;font:700 12px/1.35 system-ui,sans-serif;letter-spacing:.06em;color:#e8f4ff;background:rgba(10,6,22,.78);border:1px solid #2ff3ff;display:none';document.body.appendChild(hud);
 const stars=()=>{try{if(!stEl)return;if(lvl>3){if(stCol===null)stCol=stEl.style.color;stEl.textContent='★'.repeat(lvl);stEl.style.color='#ff3b3b'}else if(stCol!==null){stEl.style.color=stCol;stCol=null}}catch(e){}};
 // ---- heist
 const H={s:0,prog:0,cd:0,t:0,drop:null,term:null,grp:null,beam:null,dgrp:null};
 const DROPS=[[-1200,-800],[-960,640],[-400,-1120],[240,1120],[-1040,0],[-160,-880],[560,-1040]];
 const findTerm=()=>{const cx=2200,cz=430;for(let r=0;r<=60;r+=4)for(let a=0;a<12;a++){const x=cx+Math.cos(a*.5236)*r,z=cz+Math.sin(a*.5236)*r;let free=1;for(let dx=-5;dx<=5&&free;dx+=2.5)for(let dz=-5;dz<=5;dz+=2.5)if(hbSol(x+dx,z+dz)){free=0;break}if(free)return{x,z}}return{x:cx,z:cz}};
 const mkBeam=(col,h)=>{const g=new T3.Group();const b=new T3.Mesh(new T3.CylinderGeometry(1.1,1.1,h,16,1,true),addM(col,.22));b.position.y=h/2;const r=new T3.Mesh(ringG,addM(col,.9));r.scale.setScalar(4.5);r.position.y=.2;g.add(b);g.add(r);g.userData.r=r;return g};
 try{H.term=findTerm();H.grp=mkBeam(0x2ff3ff,36);const box=new T3.Mesh(new T3.BoxGeometry(1.4,1.2,.8),new T3.MeshStandardMaterial({color:0x1a2030,roughness:.5,metalness:.6}));box.position.y=.6;
  const scr=new T3.Mesh(new T3.PlaneGeometry(1.1,.6),new T3.MeshBasicMaterial({color:0x2ff3ff}));scr.position.set(0,.85,.41);H.grp.add(box);H.grp.add(scr);H.grp.position.set(H.term.x,0,H.term.z);sc.add(H.grp);
  H.dgrp=mkBeam(0xffd24a,60);H.dgrp.visible=false;sc.add(H.dgrp)}catch(e){console.warn('[wanted+] heist marker failed',e)}
 const failHeist=why=>{if(H.s!==2)return;H.s=3;H.cd=90;H.dgrp.visible=false;try{msg('HEIST FAILED — '+why,'#ff5a5a')}catch(e){}};
 const stepHeist=dt=>{
  if(!H.grp)return;const tm=H.term;
  if(H.s===3){H.cd-=dt;if(H.cd<=0){H.s=0;H.prog=0}}
  H.grp.visible=H.s===0||H.s===1;
  if(H.s===0||H.s===1){const d=Math.hypot(pl.x-tm.x,pl.z-tm.z);H.grp.userData.r&&(H.grp.userData.r.rotation.y=T);
   if(d<4.5&&Math.abs(pl.v)<5&&!pl.dead){H.s=1;H.prog+=dt/6;if(H.prog>=1){
     H.s=2;H.t=330;const dp=DROPS.filter(q=>Math.hypot(q[0]-tm.x,q[1]-tm.z)>1200);const q=dp[rnd()*dp.length|0]||DROPS[0];H.drop={x:q[0],z:q[1]};H.dgrp.position.set(q[0],0,q[1]);H.dgrp.visible=true;H.grp.visible=false;
     heat=3.9;pres=Math.max(pres,60);try{msg('DATA CORE ACQUIRED — ARMY ON ALERT. Deliver it to the gold marker.','#ffd24a')}catch(e){}}}
   else if(H.prog>0){H.prog=Math.max(0,H.prog-dt*.5);if(H.prog===0)H.s=0}
   if(d<60&&H.s<2){hud.style.display='block';hud.style.borderColor='#2ff3ff';hud.innerHTML='ARMY TERMINAL<br><span style="font-weight:500;letter-spacing:0;color:#a79bd0">Stay within 4 m for 6 s to breach. The alarm will raise your wanted level.</span>'+(H.prog>0?'<div style="margin-top:5px;height:6px;background:#1b1138;border-radius:3px"><div style="height:6px;width:'+(H.prog*100|0)+'%;background:#2ff3ff;border-radius:3px"></div></div>':'')}
   else if(H.s<2)hud.style.display='none'}
  if(H.s===2){H.t-=dt;const d=Math.hypot(pl.x-H.drop.x,pl.z-H.drop.z);H.dgrp.userData.r&&(H.dgrp.userData.r.rotation.y=-T);
   hud.style.display='block';hud.style.borderColor='#ffd24a';hud.innerHTML='DATA CORE · DELIVER<br><span style="font-weight:500;letter-spacing:0;color:#ffd24a">'+(d/1000).toFixed(2)+' km · '+Math.max(0,H.t|0)+' s</span>';
   if(d<9&&(Math.abs(pl.v)<6||onFoot)){H.s=3;H.cd=240;H.dgrp.visible=false;W.heists++;saveW();try{PRG.xp(800)}catch(e){}try{msg('DATA CORE DELIVERED  +800 XP','#ffd24a')}catch(e){}}
   else if(H.t<=0)failHeist('time ran out');else if(pl.dead)failHeist('you went down')}
  if(H.s===3)hud.style.display='none'};
 // ---- per-frame
 dzTick.push((dt,t)=>{try{
  if(!ok()){return}
  dt=Math.min(dt,.1);warnT-=dt;
  updateLevel(dt);
  if(lvl>=4){rbT-=dt;if(rbT<=0){rbT=16+rnd()*8;placeRB()}}
  stepRB(dt);stepUnits(dt);stepStrikes(dt);stepHeist(dt);
  saveT-=dt;if(saveT<=0){saveT=20;saveW()}
 }catch(e){if(!window.__wpErr){window.__wpErr=1;console.warn('[wanted+] tick error',e)}}});
 // stars are drawn by the game's own HUD each frame; overwrite after it (tileCull runs after the camera/HUD update)
 {const tc=tileCull;tileCull=function(){const r=tc.apply(this,arguments);stars();return r}}
 // reset / bust clear everything
 try{const r0=reset;reset=function(){try{if(H.s===2)failHeist('reset');clearAll()}catch(e){}return r0.apply(this,arguments)}}catch(e){}
 try{if(typeof bust==='function'){const b0=bust;bust=function(){try{if(H.s===2)failHeist('busted');clearAll()}catch(e){}return b0.apply(this,arguments)}}}catch(e){}
 // radar
 try{if(typeof EV!=='undefined'&&EV.blips){const b0=EV.blips;EV.blips=function(blip){b0.apply(this,arguments);try{
  if(H.grp&&(H.s===0||H.s===1))blip(H.term.x,H.term.z,'#2ff3ff',5,'d',1);if(H.s===2&&H.drop)blip(H.drop.x,H.drop.z,'#ffd24a',6,'d',1);
  for(const u of units)if(!u.rb&&!u.wr&&u.x<9e4)blip(u.x,u.z,'#ff3b3b',4,'d',0)}catch(e){}}}}catch(e){}
 // achievements (added to features-plus' list when present)
 try{if(window.__plus&&window.__plus.AC){const AC=window.__plus.AC;AC.push(['star4','Heavy Heat','Reach 4 wanted stars.',()=>W.max>=4],['star6','Total War','Reach 6 wanted stars.',()=>W.max>=6],['spike','Flat Out','Run over a spike strip.',()=>W.spike>0],['heist','Core Breach','Deliver the army data core.',()=>W.heists>0]);if(window.__plus.lab)window.__plus.lab()}}catch(e){}
 window.__wp={W,units,bls,strikes,H,placeRB,strike,bump(n){pres+=n;heat=Math.max(heat,3.9)},get lvl(){return lvl},set sp(v){spT=v},get pres(){return pres}};
 console.log('[wanted+] six-star wanted + army heist ready');
}catch(e){console.warn('[wanted+] disabled:',e)}})();
