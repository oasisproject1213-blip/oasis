/* NEON DRIVE classic · STREET+ (p77) · plain script after story-plus.js; js/game.js is unchanged. Original code only.
   1. Melee on foot: Z (gamepad X while on foot) throws a punch at the nearest pedestrian or police officer in front of you.
      Pedestrians are knocked down for a few seconds (3 punches in a row = takedown, longer), nearby people panic, and assault raises your wanted heat.
      Police take 1 hit of damage per punch; they go down after 4. No cash is awarded.
   2. Street car meets: every few minutes a meet of six parked cars forms on a junction somewhere in the city (radar blip, violet beam, news line).
      Drive in and park inside the circle (or walk up) for 4 s to join: street-cred XP once per meet. It disperses after about three minutes.
   Stats are saved in localStorage 'nd_sp'; two achievements are added (Street Fighter, Regular).
   Everything is wrapped in try/catch; a missing game internal logs a warning and the game runs unchanged. */
(()=>{try{
 const miss=[];for(const [n,f] of Object.entries({dzTick:()=>dzTick,PED:()=>PED,POL:()=>POL,ALL:()=>ALL,CARS:()=>CARS,mkc:()=>mkc,pickModel:()=>pickModel,pl:()=>pl,sc:()=>sc,msg:()=>msg,crime:()=>crime,P:()=>P,E:()=>E}))try{if(f()===undefined)miss.push(n)}catch(e){miss.push(n)}
 if(miss.length){console.warn('[street+] skipped, missing:',miss.join(','));return}
 const T3=THREE,rnd=Math.random;
 const ok=()=>typeof run!=='undefined'&&run&&!(typeof inShop!=='undefined'&&inShop)&&!(typeof uiOpen!=='undefined'&&uiOpen);
 // same effect as the game's own (private) panic(): nearby pedestrians run away from the point
 const panic=(x,z,r)=>{PED.forEach((p,i)=>{if(i<150&&!p.dead&&!p.cm&&Math.hypot(p.x-x,p.z-z)<r){p.sp=3.4;p.sg=(p.pa?p.z-z:p.x-x)>=0?1:-1;p.idle=0;p.chat=0;p.hh=undefined}})};
 const SS=(()=>{const d={ko:0,tk:0,meets:0};try{Object.assign(d,JSON.parse(localStorage.getItem('nd_sp')||'{}'))}catch(e){}return d})();
 const saveS=()=>{try{localStorage.setItem('nd_sp',JSON.stringify(SS))}catch(e){}};
 const xp=n=>{try{PRG.xp(n)}catch(e){}try{msg('+'+n+' STREET CRED XP','#fcee0a')}catch(e){}};
 // ------------------------------------------------------------------ melee
 let cd=0,combo=0,comboT=0,hintShown=0;
 const punch=()=>{
  if(cd>0||!ok()||!onFoot||pl.dead)return;cd=.5;
  const fx=Math.sin(pl.h),fz=-Math.cos(pl.h);let best=null,bd=2.6,kind='';
  for(let i=0;i<150&&i<PED.length;i++){const p=PED[i];if(!p||p.dead>0||p.cm||p.x>9e4)continue;const dx=p.x-pl.x,dz=p.z-pl.z,d=Math.hypot(dx,dz);if(d>bd||d<.01)continue;if((dx*fx+dz*fz)/d<.35)continue;best=p;bd=d;kind='ped'}
  for(const c of POL){if(!c||!c.on||c.x>9e4||c.v>3)continue;const dx=c.x-pl.x,dz=c.z-pl.z,d=Math.hypot(dx,dz)-1.2;if(d>bd||d<-1)continue;if((dx*fx+dz*fz)/Math.max(.01,Math.hypot(dx,dz))<.35)continue;best=c;bd=d;kind='cop'}
  try{fxBurst('spark',pl.x+fx*.9,1.2,pl.z+fz*.9,best?7:2)}catch(e){}
  if(!best){combo=0;return}
  try{sfx('hit',.9,best.x,best.z)}catch(e){}
  combo=comboT>0?combo+1:1;comboT=1.3;
  if(kind==='ped'){const take=combo>=3;best.dead=take?9:5;best.fall=0;SS.ko++;if(take){SS.tk++;combo=0;try{msg('TAKEDOWN','#ff3cac')}catch(e){}}saveS();
   try{panic(best.x,best.z,20);crime(take?26:12)}catch(e){}}
  else{best.hp=(best.hp??4)-1;try{crime(45)}catch(e){}
   if(best.hp<=0){best.on=0;best.m.visible=false;best.x=1e5;SS.ko++;saveS();try{msg('OFFICER DOWN','#ff7a1a');crime(90)}catch(e){}}else{try{msg('ASSAULTING AN OFFICER','#ff5a5a')}catch(e){}}}
  check()};
 addEventListener('keydown',e=>{if(e.key.toLowerCase()==='z'&&!e.repeat&&!/INPUT|SELECT|TEXTAREA/.test((document.activeElement||{}).tagName||''))punch()});
 // ------------------------------------------------------------------ car meets
 const meet={on:0,t:0,x:0,z:0,cars:[],grp:null,joined:0,hold:0};
 const NOMEET=c=>{const k=c&&c[13]&&c[13].k;return ['mbt','recon','armor','troop','heli','plane','boat','bus','coach','dump','crane','amb','fire','box','cruiser'].includes(k)||/bus|police|cruiser|parcelbox|truck|van\b|taxi|ambulance|fire|dump|crane|coach|tractor|forklift|cart|mbt|warden|recon|bulwark|troop/i.test(String(c&&c[0]||''))};
 const lst=n=>{try{return eval(n)}catch(e){return[]}};
 const showIdx=()=>{const bad=[].concat(lst('JUNK'),lst('RARE'),lst('UTIL'),lst('TANK'));const o=[];CARS.forEach((c,i)=>{if(c&&c[8]>=56&&c[3]<=5.3&&!NOMEET(c)&&!bad.includes(c[0]))o.push(i)});return o};
 const ringG=new T3.RingGeometry(.9,1,48).rotateX(-Math.PI/2);
 const addM=(c,o)=>new T3.MeshBasicMaterial({color:c,transparent:true,opacity:o,blending:T3.AdditiveBlending,depthWrite:false});
 const mkBeam=()=>{const g=new T3.Group(),b=new T3.Mesh(new T3.CylinderGeometry(1.3,1.3,60,16,1,true),addM(0xb36bff,.2));b.position.y=30;const r=new T3.Mesh(ringG,addM(0xb36bff,.9));r.scale.setScalar(9.5);r.position.y=.2;g.add(b);g.add(r);g.userData.r=r;return g};
 const spawnMeet=(x,z)=>{
  endMeet(1);meet.on=1;meet.t=190;meet.x=x;meet.z=z;meet.joined=0;meet.hold=0;
  if(!meet.grp){meet.grp=mkBeam();sc.add(meet.grp)}meet.grp.position.set(x,0,z);meet.grp.visible=true;
  const n=6,gp=showIdx();for(let k=0;k<n;k++){const ci=gp.length?gp.splice(rnd()*gp.length|0,1)[0]:0;
   const m=mkc(CARS[ci]);m.visible=true;sc.add(m);const a=k/n*Math.PI*2+.4;
   const u={m,c:CARS[ci],x:x+Math.cos(a)*8,z:z+Math.sin(a)*8,h:a+Math.PI,v:0,dm:100,cr:0,on:1,by:1,meet:1,d:0,last:''};m.position.set(u.x,0,u.z);m.rotation.y=-u.h;meet.cars.push(u);ALL.push(u)}
  let dn='';try{dn=distName(x,z)}catch(e){}
  try{msg('CAR MEET'+(dn?' · '+dn:'')+' — see radar. Park inside the ring to join.','#b36bff')}catch(e){}
  try{if(typeof news==='function')news('Street car meet forming'+(dn?' in '+dn:'')+' — tuners are showing off','#b36bff')}catch(e){}};
 const endMeet=silent=>{if(!meet.on&&!meet.cars.length)return;for(const u of meet.cars){try{sc.remove(u.m)}catch(e){}const j=ALL.indexOf(u);if(j>=0)ALL.splice(j,1)}meet.cars.length=0;if(meet.grp)meet.grp.visible=false;meet.on=0;if(!silent){try{msg('The car meet has broken up','#a79bd0')}catch(e){}}};
 let meetT=100;
 const pickSpot=()=>{for(let k=0;k<20;k++){const a=rnd()*Math.PI*2,d=350+rnd()*450;const x=Math.round((pl.x+Math.cos(a)*d)/P)*P,z=Math.round((pl.z+Math.sin(a)*d)/P)*P;
   if(Math.abs(x)>E-120||Math.abs(z)>E-120)continue;if(Math.hypot(x-pl.x,z-pl.z)<250)continue;return{x,z}}return null};
 // ------------------------------------------------------------------ achievements
 const AC3=[['punch','Street Fighter','Knock down 10 people or officers on foot.',()=>SS.ko>=10],['meet','Regular','Join a street car meet.',()=>SS.meets>=1]];
 const check=()=>{try{for(const a of AC3)if(a[3]()&&window.__plus&&window.__plus.S&&!window.__plus.S.ach[a[0]]){window.__plus.S.ach[a[0]]=1;msg('🏆 ACHIEVEMENT  '+a[1]+' — '+a[2],'#ffd24a');if(window.__plus.lab)window.__plus.lab()}}catch(e){}};
 try{if(window.__plus&&window.__plus.AC){for(const a of AC3)window.__plus.AC.push(a);if(window.__plus.lab)window.__plus.lab()}}catch(e){}
 // radar
 try{if(typeof EV!=='undefined'&&EV.blips){const b0=EV.blips;EV.blips=function(blip){b0.apply(this,arguments);try{if(meet.on)blip(meet.x,meet.z,'#b36bff',6,'d',1)}catch(e){}}}}catch(e){}
 try{const r0=reset;reset=function(){try{endMeet(1);meetT=100}catch(e){}return r0.apply(this,arguments)}}catch(e){}
 // ------------------------------------------------------------------ per frame
 const hint=document.createElement('div');hint.style.cssText='position:fixed;left:50%;bottom:132px;transform:translateX(-50%);z-index:30;padding:5px 14px;border-radius:999px;font:700 12px system-ui,sans-serif;letter-spacing:.08em;color:#ffd0f0;background:rgba(30,8,28,.8);border:1px solid #ff3cac;display:none;pointer-events:none';hint.textContent='ON FOOT · [Z] PUNCH';document.body.appendChild(hint);let hintT=0;
 dzTick.push((dt,t)=>{try{
  dt=Math.min(dt,.1);if(cd>0)cd-=dt;if(comboT>0){comboT-=dt;if(comboT<=0)combo=0}
  const on=ok();
  if(on&&onFoot){if(hintShown<2){hintT+=dt;hint.style.display=hintT<9?'block':'none';if(hintT>=9){hintShown++;hintT=0}}}else hint.style.display='none';
  if(!on)return;
  // meets
  if(!meet.on){const busy=(window.__story&&window.__story.act)||(typeof heat!=='undefined'&&heat>=1)||onFoot;meetT-=busy?dt*.2:dt;if(meetT<=0){meetT=240+rnd()*120;const s=pickSpot();if(s)spawnMeet(s.x,s.z)}}
  else{meet.t-=dt;if(meet.grp&&meet.grp.userData.r)meet.grp.userData.r.rotation.y=t*.5;
   const d=Math.hypot(pl.x-meet.x,pl.z-meet.z);
   if(!meet.joined&&d<8&&(onFoot||Math.abs(pl.v)<4)){meet.hold+=dt;if(meet.hold>=4){meet.joined=1;SS.meets++;saveS();try{msg('YOU JOINED THE MEET','#b36bff')}catch(e){}xp(80);check()}}else if(!meet.joined)meet.hold=Math.max(0,meet.hold-dt);
   if(meet.t<=0||(d>1100)){endMeet(0);meetT=240+rnd()*120}}
 }catch(e){if(!window.__stErr){window.__stErr=1;console.warn('[street+] tick error',e)}}});
 window.__st={SS,meet,punch,spawnMeet,endMeet,get combo(){return combo}};
 console.log('[street+] melee + car meets ready');
}catch(e){console.warn('[street+] disabled:',e)}})();
