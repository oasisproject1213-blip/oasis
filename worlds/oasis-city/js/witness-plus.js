// NEON DRIVE 0.6.2 — POLICE ACT ON WHAT THEY KNOW.
// Stars only come if a cop, camera, alarm or witness saw it. A civilian needs a few seconds to call it in.
// Break line of sight to shake them: hide under decks or in alleys, switch cars, or use a spray bay. Alt+P toggles.
(()=>{'use strict';try{
 const T3=THREE,cfg={on:(()=>{try{return localStorage.getItem('nd_wit')!=='0'}catch(e){return true}})()};
 let prev=0,pending=0,call=null,knownT=0,trace=null,unseen=0,state='',lookT=0,seen=false,quiet=0,spray=0,sprayCool=0,hudT=0,last='';
 const say=(t,c)=>{try{msg(t,c)}catch(e){}};
 const stars=()=>{let s=Math.min(3,heat|0);try{if(window.__wp)s=Math.max(s,window.__wp.lvl|0)}catch(e){}return s};
 // ---------------------------------------------------------------- sight
 const los=(ax,az,bx,bz)=>{const dx=bx-ax,dz=bz-az,n=Math.ceil(Math.hypot(dx,dz)/5);for(let i=1;i<n;i++){const k=i/n;if(inB(ax+dx*k,az+dz*k))return false}return true};
 const cops=()=>{const o=[];for(const p of POL)if(p.on&&p.x<9e4)o.push(p);try{for(const u of window.__wp.units)if(!u.wr&&isFinite(u.x))o.push(u)}catch(e){}return o};
 const cover=()=>{if(GAR.on||FLR.on||inShop)return'INDOORS';if(window.__hwFlags&&window.__hwFlags.hi)return null;const x=pl.x,z=pl.z;
  try{for(const d of window.__hw.DECKS){const s=d.ax?z:x,l=(d.ax?x:z)-d.c;if(Math.abs(l)<d.hw&&s>d.a&&s<d.b)return'UNDER THE DECK'}}catch(e){}
  if(Math.abs(z-RZ)<6&&Math.abs(x)<RL||Math.abs(x-RX)<6&&Math.abs(z)<RL)return'UNDER THE RAILS';
  try{for(const a of ALEY)if(a.ax==1?Math.abs(x-a.cx)<29&&Math.abs(z-a.cz)<ALW/2:Math.abs(z-a.cz)<29&&Math.abs(x-a.cx)<ALW/2)return'IN AN ALLEY'}catch(e){}
  return null};
 const copSees=(cov)=>{for(const p of cops()){const dx=pl.x-p.x,dz=pl.z-p.z,d=Math.hypot(dx,dz);if(d>(cov?28:130))continue;
   if(d>45&&Math.abs(Math.atan2(Math.sin(Math.atan2(dx,-dz)-(p.h||0)),Math.cos(Math.atan2(dx,-dz)-(p.h||0))))>1.05)continue;
   if(los(p.x,p.z,pl.x,pl.z))return p}return null};
 const camera=()=>{const i=Math.round(pl.x/P),j=Math.round(pl.z/P);return Math.abs(i)<=N&&Math.abs(j)<=N&&(((i*7+j*3)%11)+11)%11===0&&Math.hypot(pl.x-i*P,pl.z-j*P)<30};
 const civilian=r=>{let best=null,bd=r;for(let i=0;i<PED.length;i++){const p=PED[i];if(p.dead||p.x>9e4)continue;const d=Math.hypot(p.x-pl.x,p.z-pl.z);if(d<bd&&d>2.5&&los(p.x,p.z,pl.x,pl.z)){bd=d;best=p}}
  if(!best)for(const a of AI){if(a.x>9e4||a.wr)continue;const d=Math.hypot(a.x-pl.x,a.z-pl.z);if(d<Math.min(r,24)&&los(a.x,a.z,pl.x,pl.z)){best=a;break}}return best};
 // ---------------------------------------------------------------- visuals: witness marker, cop vision cones, spray bays
 const cv=document.createElement('canvas');cv.width=cv.height=128;const cg=cv.getContext('2d'),mt=new T3.CanvasTexture(cv);
 const mark=new T3.Sprite(new T3.SpriteMaterial({map:mt,depthTest:false,fog:false}));mark.scale.set(2,2,1);mark.visible=false;mark.renderOrder=999;sc.add(mark);
 const drawMark=t=>{cg.clearRect(0,0,128,128);cg.fillStyle='#ff003c';cg.beginPath();cg.arc(64,64,56,0,7);cg.fill();cg.fillStyle='#fff';cg.textAlign='center';cg.font='900 50px sans-serif';cg.fillText('☎',64,62);cg.font='900 38px sans-serif';cg.fillText(Math.ceil(t)+'s',64,104);mt.needsUpdate=true};
 const coneG=(()=>{const v=[],R_=55,A=1.0,n=10;for(let i=0;i<n;i++){const a=-A+2*A*i/n,b=-A+2*A*(i+1)/n;v.push(0,0,0,Math.sin(a)*R_,0,-Math.cos(a)*R_,Math.sin(b)*R_,0,-Math.cos(b)*R_)}const g=new T3.BufferGeometry();g.setAttribute('position',new T3.Float32BufferAttribute(v,3));return g})();
 const coneM=new T3.MeshBasicMaterial({color:0xff2040,transparent:true,opacity:.13,side:T3.DoubleSide,depthWrite:false,blending:T3.AdditiveBlending});
 const cones=Array.from({length:6},()=>{const m=new T3.Mesh(coneG,coneM);m.visible=false;sc.add(m);return m});
 const bays=[];const clear=(x,z,ax)=>{for(let d=-12;d<=12;d+=3)for(const l of[-4,0,4])if(blkd(x+(ax?l:d),z+(ax?d:l)))return false;return true};
 for(const [i,j,ax] of[[-2,-1,1],[4,4,1],[-7,6,1],[8,-7,1]]){for(let k=0;k<20;k++){const c=(i+(k%5))*P,s=(j+(k/5|0))*P+25,x=ax?c:s,z=ax?s:c;if(c===(ax?RX:RZ)||!clear(x,z,ax))continue;if(window.__feats&&window.__feats.FE.some(f=>Math.hypot(f.x-x,f.z-z)<70))continue;bays.push({x,z,ax});break}}
 const bm=new T3.MeshBasicMaterial({color:0x7df9ff}),pm_=new T3.MeshBasicMaterial({color:0x151030});
 for(const b of bays){const g=new T3.Group();for(const sd of[-1,1])for(const sz of[-4,4]){const p=new T3.Mesh(new T3.BoxGeometry(.3,4,.3),pm_);p.position.set(sd*3.4,2,sz);g.add(p)}
  for(const sz of[-4,4]){const t=new T3.Mesh(new T3.BoxGeometry(7.1,.2,.2),bm);t.position.set(0,4,sz);g.add(t)}for(const sd of[-1,1]){const t=new T3.Mesh(new T3.BoxGeometry(.2,.2,8),bm);t.position.set(sd*3.4,4,0);g.add(t)}
  const pad=new T3.Mesh(new T3.PlaneGeometry(6.6,8),new T3.MeshBasicMaterial({color:0x7df9ff,transparent:true,opacity:.16,depthWrite:false}));pad.rotation.x=-Math.PI/2;pad.position.y=.07;g.add(pad);
  const c=document.createElement('canvas');c.width=512;c.height=128;const k=c.getContext('2d');k.fillStyle='#07040f';k.fillRect(0,0,512,128);k.strokeStyle='#7df9ff';k.lineWidth=6;k.strokeRect(3,3,506,122);k.fillStyle='#7df9ff';k.textAlign='center';k.font='900 56px sans-serif';k.fillText('SPRAY BAY',256,62);k.fillStyle='#fff';k.font='700 30px sans-serif';k.fillText('stop here unseen · new paint',256,108);
  const sm=new T3.MeshBasicMaterial({map:new T3.CanvasTexture(c),fog:false});for(const [z,ry] of[[4.15,0],[-4.15,Math.PI]]){const s=new T3.Mesh(new T3.PlaneGeometry(5.6,1.4),sm);s.position.set(0,4.85,z);s.rotation.y=ry;g.add(s)}
  g.position.set(b.x,0,b.z);if(!b.ax)g.rotation.y=Math.PI/2;g.visible=false;sc.add(g);b.g=g}
 const PAINT=[0xd0021b,0x111216,0xf2f2f2,0xffb000,0x0a7d4b,0x5b2bd1,0x0d63d6,0xff5fa2,0x8a8f98];
 const repaint=()=>{const c=CARS[ci];let n;do{n=PAINT[Math.random()*PAINT.length|0]}while(n===c[1]);c[1]=n;pick(ci);try{syncParts(false)}catch(e){}return n};
 // ---------------------------------------------------------------- HUD
 const el=document.createElement('div');el.id='cophud';el.style.cssText='position:fixed;left:14px;top:calc(var(--t,0px) + 188px);z-index:29;pointer-events:none;display:none;font:900 12px system-ui,sans-serif;letter-spacing:.14em;padding:4px 12px;border-radius:999px;background:rgba(6,4,18,.82);border:1px solid;white-space:nowrap';document.body.appendChild(el);
 const hud=(t,c)=>{const h=c+t;if(h!==last){last=h;if(t){el.textContent=t;el.style.color=c;el.style.borderColor=c;el.style.display='block'}else el.style.display='none'}};
 const reset_=()=>{pending=0;call=null;mark.visible=false;unseen=0;trace=null;seen=false;for(const c of cones)c.visible=false;hud('','')};
 // ---------------------------------------------------------------- per frame
 dzTick.push(dt=>{try{
  if(!run){prev=heat;return}
  dt=Math.min(dt,.1);sprayCool=Math.max(0,sprayCool-dt);quiet=Math.max(0,quiet-dt);knownT=Math.max(0,knownT-dt);
  for(const b of bays)b.g.visible=Math.hypot(b.x-pl.x,b.z-pl.z)<520;
  if(!cfg.on||!S.pol){prev=heat;reset_();return}
  // 1. did anyone see the new offence?
  if(heat>prev+.02){const d=heat-prev;
   const sure=knownT>0||prev>=3||heat>=3.5||(window.__wp&&window.__wp.H&&window.__wp.H.s===2)||inShop||BT||PLN||FLY||!!copSees(null)||camera();
   if(!sure){const w=civilian(d>1.5?80:38);heat=prev;
    if(w){pending=Math.min(3.9,pending+d);if(!call){call={t:3,w};say('SOMEONE SAW THAT — they are calling it in','#ff9a3c')}}
    else if(!quiet){quiet=6;say('NOBODY SAW THAT','#00ff9c')}}
   else if(pending){heat=Math.min(3.9,heat+pending);pending=0;call=null}}
  // 2. the witness's phone call
  if(call){call.t-=dt;const w=call.w;mark.visible=true;mark.position.set(w.x,3.1,w.z);drawMark(Math.max(0,call.t));
   if(call.t<=0){const d=Math.hypot(w.x-pl.x,w.z-pl.z);if(d<110){heat=Math.min(3.9,heat+pending);say('WITNESS REPORTED YOU','#ff003c')}else say('GONE BEFORE THE CALL WENT THROUGH','#00ff9c');pending=0;call=null;mark.visible=false}}
  else mark.visible=false;
  const s=stars();
  // 3. sight, hiding and new rides
  if(s>0){if(!trace)trace={ci};
   const cov=cover();lookT-=dt;if(lookT<=0){lookT=.2;seen=!!copSees(cov)}
   if(seen){unseen=0;if(trace.ci!==ci&&!onFoot)trace.ci=ci}else unseen+=dt;
   const fresh=!seen&&!onFoot&&trace.ci!==ci;
   if(unseen>3){heat=Math.max(0,heat-dt*(.06+(cov?.12:0)+(fresh?.3:0)))}
   state=seen?'seen':unseen>3?(fresh?'fresh':cov?'hidden':'evading'):'lost';
   hud(seen?'◉ POLICE SEE YOU':fresh?'NEW RIDE · they want the wrong car':cov?'HIDDEN · '+cov:unseen>3?'EVADING · stay out of sight':'BREAKING LINE OF SIGHT…',seen?'#ff3b5c':fresh||cov?'#00ff9c':'#fcee0a');
   const cp=cops();cones.forEach((m,i)=>{const p=cp[i];m.visible=!!p&&Math.hypot(p.x-pl.x,p.z-pl.z)<260;if(m.visible){m.position.set(p.x,.12,p.z);m.rotation.y=-(p.h||0)}})}
  else{if(trace){trace=null;unseen=0;seen=false;state='';for(const c of cones)c.visible=false}hud('','')}
  // 4. spray bays
  let on=null;if(!onFoot&&!inShop&&!BT&&!PLN&&!FLY)for(const b of bays)if(Math.abs((b.ax?pl.x-b.x:pl.z-b.z))<3.2&&Math.abs((b.ax?pl.z-b.z:pl.x-b.x))<4){on=b;break}
  if(on&&!sprayCool&&Math.abs(pl.v)<6){spray+=dt;if(spray>=1.2){spray=0;sprayCool=60;const was=stars();if(was&&seen){say('THEY SAW YOU DRIVE IN — lose them first','#ff7a1a');sprayCool=8}else{repaint();if(was||pending){knownT=0;heat=0;pending=0;call=null;say('NEW PAINT — the police have nothing on you','#7df9ff')}else say('NEW PAINT','#7df9ff');try{sfx('door')}catch(e){}}}
   else hud('SPRAY BAY · hold still…','#7df9ff')}else spray=0;
  prev=heat;
 }catch(e){window.__wit.err++;if(window.__wit.err===1)console.warn('[witness+] tick',e)}});
 try{const b0=EV.blips;EV.blips=function(blip){b0.apply(this,arguments);try{const w=stars()>0||pending>0;for(const b of bays)if(w||Math.hypot(b.x-pl.x,b.z-pl.z)<600)blip(b.x,b.z,'#7df9ff',4,'d',w?1:0);if(call)blip(call.w.x,call.w.z,'#ff9a3c',5,'d',1)}catch(e){}}}catch(e){}
 try{const m0=EV.map;EV.map=function(g){m0.apply(this,arguments);try{g.fillStyle='#7df9ff';for(const b of bays)g.fillRect(b.x-6,b.z-6,12,12)}catch(e){}}}catch(e){}
 for(const k of['bust','reset']){try{if(k==='bust'){const f=bust;bust=function(){reset_();prev=0;return f.apply(this,arguments)}}else{const f=reset;reset=function(){reset_();prev=0;return f.apply(this,arguments)}}}catch(e){}}
 addEventListener('keydown',e=>{if(e.altKey&&(e.key==='p'||e.key==='P')){e.preventDefault();e.stopImmediatePropagation();cfg.on=!cfg.on;if(!cfg.on){reset_()}prev=heat;try{localStorage.setItem('nd_wit',cfg.on?'1':'0')}catch(x){}say(cfg.on?'WITNESS POLICE ON':'WITNESS POLICE OFF — every offence is known at once','#7cf4ff')}},true);
 window.__wit={cfg,bays,known(){knownT=.5},repaint,cover,copSees,los,camera,civilian,get pending(){return pending},get call(){return call},get state(){return state},get trace(){return trace},err:0};
 console.log('[witness+] witness-based police ready, '+bays.length+' spray bays');
}catch(e){console.warn('[witness+] disabled:',e)}})();
