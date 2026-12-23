/* NEON DRIVE classic · ACT+ (p95) · plain script, loaded after fun-plus.js and before clean-plus.js; js/game.js is unchanged. Original code only.
   1. DATA SHARDS: 36 glowing shards hidden along the streets of the old city blocks (same places every time). Drive or walk through one to collect it.
      Shards within 300 m show on the radar. 15 XP each, bonus XP at 10 / 25 / 36 collected. Progress saved in localStorage 'nd_act'.
   2. RUSH JOBS: press the RUSH button in the MENU row (or Alt+R) while driving: a pick-up marker appears a few hundred metres away, then a drop-off
      marker with a countdown. Arrive in time for XP (more for speed, less if the cargo got damaged). A failed job costs nothing. Click RUSH again to cancel.
   3. Five achievements are appended to the ACHIEVEMENTS list.
   Rewards are street-cred XP and achievements only. NO cash or credits are awarded (the economy is deliberately untouched).
   Everything is try/catch'd: if a game internal is missing the script logs a warning and the game runs unchanged. */
(()=>{try{
 const miss=[];for(const [n,f] of Object.entries({dzTick:()=>dzTick,pl:()=>pl,sc:()=>sc,msg:()=>msg,P:()=>P,blkd:()=>blkd}))try{if(f()===undefined)miss.push(n)}catch(e){miss.push(n)}
 if(miss.length){console.warn('[act+] skipped, missing:',miss.join(','));return}
 const T3=THREE,doc=document;
 const ok=()=>typeof run!=='undefined'&&run&&!(typeof inShop!=='undefined'&&inShop);
 const flying=()=>(typeof FLY!=='undefined'&&FLY)||(typeof BT!=='undefined'&&BT)||(typeof PLN!=='undefined'&&PLN)||(typeof PCH!=='undefined'&&PCH);
 const driving=()=>ok()&&!onFoot&&!flying()&&typeof ci!=='undefined'&&CARS[ci]&&!pl.dead;
 const xp=n=>{try{if(typeof PRG!=='undefined'&&PRG.xp)PRG.xp(n)}catch(e){}};
 const toast=(t,c)=>{try{msg(t,c)}catch(e){}};
 const A=(()=>{const d={got:[],rush:0,rushBest:0,rushFail:0};try{Object.assign(d,JSON.parse(localStorage.getItem('nd_act')||'{}'))}catch(e){}if(!Array.isArray(d.got))d.got=[];return d})();
 let dirty=0,saveT=0;const save=()=>{try{localStorage.setItem('nd_act',JSON.stringify(A))}catch(e){}dirty=0};
 // a street point: on a north-south street (x = multiple of P) or an east-west one, never inside a building
 const rng=s=>()=>((s=Math.imul(s^s>>>15,1|s)+0x6D2B79F5|0)>>>0)/4294967296;
 const streetPt=(r,span)=>{for(let t=0;t<60;t++){const i=Math.round((r()*2-1)*span),j=Math.round((r()*2-1)*span),off=(r()*2-1)*28;
   const ns=r()<.5,x=ns?i*P:i*P+off,z=ns?j*P+off:j*P;if(!blkd(x,z)&&Math.abs(x)<(typeof E0!=='undefined'?E0:960)-20&&Math.abs(z)<(typeof E0!=='undefined'?E0:960)-20)return[x,z]}return null};
 // ---------------------------------------------------------------- markers
 const beamG=new T3.CylinderGeometry(.7,.7,70,14,1,true),ringG=new T3.RingGeometry(3.2,3.7,36).rotateX(-Math.PI/2),shardG=new T3.OctahedronGeometry(.9,0);
 const mkBeam=col=>{const g=new T3.Group();const b=new T3.Mesh(beamG,new T3.MeshBasicMaterial({color:col,transparent:true,opacity:.28,blending:T3.AdditiveBlending,depthWrite:false,side:T3.DoubleSide}));b.position.y=34;
  const r=new T3.Mesh(ringG,new T3.MeshBasicMaterial({color:col,transparent:true,opacity:.8,blending:T3.AdditiveBlending,depthWrite:false}));r.position.y=.25;g.add(b,r);g.frustumCulled=false;return g};
 const gy=()=>(typeof TER!=='undefined'&&TER.cy)||0;
 // ---------------------------------------------------------------- 1. data shards
 const NS=36,shards=[];
 {const r=rng(90210);for(let k=0;k<NS;k++){const p=streetPt(r,11);if(!p){continue}
   const m=new T3.Mesh(shardG,new T3.MeshBasicMaterial({color:k%2?0x2ff3ff:0xff3fd0}));m.position.set(p[0],1.7,p[1]);m.scale.set(.8,1.3,.8);m.visible=false;
   const halo=new T3.Mesh(new T3.SphereGeometry(1.5,10,8),new T3.MeshBasicMaterial({color:k%2?0x2ff3ff:0xff3fd0,transparent:true,opacity:.18,blending:T3.AdditiveBlending,depthWrite:false}));m.add(halo);
   sc.add(m);shards.push({k,x:p[0],z:p[1],m,got:A.got.includes(k)})}}
 const nGot=()=>shards.filter(s=>s.got).length;
 const collect=s=>{s.got=true;s.m.visible=false;if(!A.got.includes(s.k))A.got.push(s.k);dirty=1;const n=nGot();xp(15);
  let extra='';if(n===10){xp(60);extra='  ·  +60 bonus'}if(n===25){xp(150);extra='  ·  +150 bonus'}if(n===shards.length){xp(400);extra='  ·  +400 bonus'}
  toast('◆ DATA SHARD '+n+'/'+shards.length+'  ·  +15 XP'+extra,'#2ff3ff');try{sfx('cash')}catch(e){}};
 // ---------------------------------------------------------------- 2. rush jobs
 const J={st:0,px:0,pz:0,dx:0,dz:0,t:0,t0:0,cdm0:100,beam:null,ok:0};
 const stopJob=why=>{if(J.beam){sc.remove(J.beam);J.beam=null}if(J.st&&why)toast(why,'#ff6b6b');J.st=0};
 const startJob=()=>{if(!driving()){toast('RUSH: get in a car first','#ffcc66');return}
  if(J.st){stopJob('RUSH cancelled');return}
  const r=Math.random;let a=null,tries=0;while(!a&&tries++<40){const q=streetPt(r,11);if(!q)continue;const d=Math.hypot(q[0]-pl.x,q[1]-pl.z);if(d>200&&d<520)a=q}
  let b=null;tries=0;while(a&&!b&&tries++<60){const q=streetPt(r,11);if(!q)continue;const d=Math.hypot(q[0]-a[0],q[1]-a[1]);if(d>550&&d<1100)b=q}
  if(!a||!b){toast('RUSH: no route found, try again','#ffcc66');return}
  J.px=a[0];J.pz=a[1];J.dx=b[0];J.dz=b[1];J.st=1;J.beam=mkBeam(0xffd24a);J.beam.position.set(J.px,gy(),J.pz);sc.add(J.beam);
  toast('RUSH JOB  ·  collect the package at the gold marker','#ffd24a')};
 // ---------------------------------------------------------------- UI: HUD line + MENU button
 const hud=doc.createElement('div');hud.style.cssText='position:fixed;left:50%;top:132px;transform:translateX(-50%);z-index:29;pointer-events:none;font:800 13px/1.2 system-ui,sans-serif;letter-spacing:.08em;color:#ffd24a;text-shadow:0 0 8px rgba(255,210,74,.6),0 2px 4px #000;display:none;white-space:nowrap';doc.body.appendChild(hud);
 const btn=doc.createElement('button');btn.style.cssText='position:fixed;left:540px;top:96px;z-index:30;font:700 11px/1 system-ui,sans-serif;letter-spacing:.1em;color:#ffd24a;background:rgba(20,14,36,.78);border:1px solid #ffd24a;border-radius:999px;padding:6px 12px;cursor:pointer;display:none';
 const lab=()=>{btn.textContent=J.st?'RUSH ✕ CANCEL':'RUSH JOB'};lab();btn.onclick=()=>{startJob();lab()};doc.body.appendChild(btn);
 addEventListener('keydown',e=>{if(e.altKey&&(e.key==='r'||e.key==='R')&&ok()){e.preventDefault();e.stopImmediatePropagation();startJob();lab()}},true);
 // ---------------------------------------------------------------- radar blips
 try{if(typeof EV!=='undefined'&&EV.blips){const b0=EV.blips;EV.blips=function(blip){b0.apply(this,arguments);try{
   for(const s of shards){if(s.got)continue;const dx=s.x-pl.x,dz=s.z-pl.z;if(dx*dx+dz*dz<300*300)blip(s.x,s.z,'#2ff3ff',4,'d',1)}
   if(J.st===1)blip(J.px,J.pz,'#ffd24a',6,'d',1);if(J.st===2)blip(J.dx,J.dz,'#ffd24a',6,'d',1)}catch(e){}}}}catch(e){}
 // ---------------------------------------------------------------- achievements
 try{const PL=window.__plus;if(PL&&PL.AC){PL.AC.push(
  ['shd10','Data Hunter','Collect 10 data shards.',()=>nGot()>=10],
  ['shd25','Signal Collector','Collect 25 data shards.',()=>nGot()>=25],
  ['shd36','Full Archive','Collect all 36 data shards.',()=>shards.length>0&&nGot()>=shards.length],
  ['rush1','Courier','Finish a rush job.',()=>A.rush>=1],
  ['rush10','Night Runner','Finish 10 rush jobs.',()=>A.rush>=10]);if(PL.lab)PL.lab()}}catch(e){}
 // ---------------------------------------------------------------- per frame
 let spin=0;
 dzTick.push((dt,t)=>{try{
  const on=ok();btn.style.display=on?'block':'none';if(!on){hud.style.display='none';return}
  if(dt>.25)dt=.25;spin+=dt;
  // shards
  for(const s of shards){if(s.got)continue;const dx=s.x-pl.x,dz=s.z-pl.z,d2=dx*dx+dz*dz;const vis=d2<260*260;if(s.m.visible!==vis)s.m.visible=vis;if(!vis)continue;
   s.m.rotation.y=spin*1.6;s.m.position.y=1.7+Math.sin(spin*2+s.k)*.25+(typeof TER!=='undefined'&&TER.cy&&Math.abs(dx)<400?0:0);
   const rad=onFoot?3:4.6;if(d2<rad*rad&&!pl.dead&&!flying())collect(s)}
  // rush
  if(J.st&&!driving()&&!(typeof onFoot!=='undefined'&&onFoot&&J.st)){/* in a shop or flying: pause the clock */}
  if(J.st===1){hud.style.display='block';const d=Math.hypot(J.px-pl.x,J.pz-pl.z);hud.textContent='RUSH · PICK UP  '+Math.round(d)+' m';
   if(d<8&&driving()){const dist=Math.hypot(J.dx-J.px,J.dz-J.pz);J.t0=J.t=Math.round(dist/17+22);J.cdm0=typeof cdm==='number'?cdm:100;
    sc.remove(J.beam);J.beam=mkBeam(0x2ff3ff);J.beam.position.set(J.dx,gy(),J.dz);sc.add(J.beam);J.st=2;toast('PACKAGE LOADED  ·  deliver to the cyan marker in '+J.t+' s','#2ff3ff')}}
  else if(J.st===2){J.t-=dt;const d=Math.hypot(J.dx-pl.x,J.dz-pl.z),m=Math.max(0,J.t);hud.style.display='block';
   hud.style.color=J.t<10?'#ff6b6b':'#2ff3ff';hud.textContent='RUSH · DELIVER  '+Math.round(d)+' m  ·  '+Math.floor(m/60)+':'+String(Math.floor(m%60)).padStart(2,'0');
   if(d<9&&driving()){const dmg=Math.max(0,J.cdm0-(typeof cdm==='number'?cdm:100)),frac=Math.max(0,J.t)/J.t0,x=Math.max(20,Math.round((50+80*frac)*(dmg>25?.5:dmg>8?.75:1)));
    A.rush++;dirty=1;xp(x);toast('📦 DELIVERED  ·  +'+x+' XP'+(dmg>8?'  (cargo damaged)':'')+(frac>.5?'  (fast!)':''),'#7cff9b');stopJob();lab()}
   else if(J.t<=0){A.rushFail++;dirty=1;stopJob('RUSH FAILED  ·  too slow');lab()}
   if(pl.dead&&J.st){stopJob('RUSH FAILED  ·  vehicle wrecked');lab()}}
  else{hud.style.display='none';hud.style.color='#ffd24a'}
  if(J.beam)J.beam.children[1].material.opacity=.55+.3*Math.sin(spin*5);
  lab();saveT-=dt;if(saveT<=0){saveT=15;if(dirty)save()}}catch(e){if(!window.__act.err)console.warn('[act+] frame error',e);window.__act.err=(window.__act.err||0)+1}});
 addEventListener('beforeunload',()=>{if(dirty)save()});
 window.__act={A,J,shards,collect,startJob,stopJob,err:0};
 console.log('[act+] data shards ('+shards.length+') + rush jobs ready');
}catch(e){console.warn('[act+] disabled:',e)}})();
