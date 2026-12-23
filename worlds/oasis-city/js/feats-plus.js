// NEON DRIVE 0.6.1 — STREET FEATS. Speed traps, jump ramps and swerve zones placed around the city.
// Each is scored 1-3 stars against your own vehicle's top speed, with a personal best kept per spot. XP only.
(()=>{'use strict';try{
 const T3=THREE,KEY='nd_feats',CAP={trap:10,jump:8,swerve:6},NAME={trap:'SPEED TRAP',jump:'DANGER JUMP',swerve:'SWERVE ZONE'},COL={trap:'#ffd24a',jump:'#ff7a1a',swerve:'#ff4fd8'};
 const RH=1.4,RL=8,RW=2.1,G=16,SW=45;
 let REC={};try{REC=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch(e){REC={}}
 const store=()=>{try{localStorage.setItem(KEY,JSON.stringify(REC))}catch(e){}};
 const say=(t,c)=>{try{msg(t,c)}catch(e){}};
 // ---------------------------------------------------------------- placement
 let seed=90210;const rnd_=()=>(seed=(seed*16807)%2147483647)/2147483647;
 const FE=[];
 const pt=(ax,c,s)=>ax?[c,s]:[s,c];
 const clear=(ax,c,s,half)=>{for(let d=-half;d<=half;d+=3)for(const l of[-3,0,3]){const q=pt(ax,c+l,s+d);if(blkd(q[0],q[1]))return false}return true};
 const far=(x,z)=>FE.every(f=>Math.hypot(f.x-x,f.z-z)>230);
 const place=(type,ax,k,m)=>{const c=k*P,s=m*P+40;if((!ax&&c===RZ)||(ax&&c===RX))return false;const q=pt(ax,c,s);if(!far(q[0],q[1])||!clear(ax,c,s,type==='swerve'?SW+6:16))return false;
  FE.push({id:type[0]+':'+ax+':'+k+':'+m,type,ax,c,s,x:q[0],z:q[1],cool:0,run:null});return true};
 // one of each close to the start so they are found early
 for(const [type,list] of [['trap',[[1,0,-3],[1,1,-2],[1,-1,-3],[0,2,0]]],['jump',[[1,0,-7],[1,2,1],[0,3,1],[1,-2,0]]],['swerve',[[0,0,1],[1,-3,2],[0,4,-3],[1,3,-4]]]])for(const a of list)if(place(type,a[0],a[1],a[2]))break;
 for(const type of['trap','jump','swerve'])for(let tries=0;tries<900&&FE.filter(f=>f.type===type).length<CAP[type];tries++)place(type,rnd_()<.5?1:0,Math.floor(rnd_()*31)-15,Math.floor(rnd_()*30)-15);
 // ---------------------------------------------------------------- scoring rules
 const topOf=()=>(CARS[ci]&&CARS[ci][8])||50;
 const flight=v=>{const vy=v*RH/RL*1.1;return v*(vy+Math.sqrt(vy*vy+2*G*RH))/G};
 const FR={trap:[.55,.72,.88],jump:[.45,.62,.8]};
 const marks=f=>{const t=topOf();return f.type==='trap'?FR.trap.map(k=>Math.round(t*k*3.6)):f.type==='jump'?FR.jump.map(k=>Math.round(flight(t*k))):[7,14,24]};
 const unit={trap:' km/h',jump:' m',swerve:' pts'};
 const starStr=n=>'★'.repeat(n)+'☆'.repeat(3-n);
 // ---------------------------------------------------------------- visuals
 const txt=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T3.CanvasTexture(c);return{c,t}};
 const board=f=>{const r=REC[f.id];const g=f.sign.c.getContext('2d'),w=512,h=128;g.fillStyle='#07040f';g.fillRect(0,0,w,h);g.strokeStyle=COL[f.type];g.lineWidth=6;g.strokeRect(3,3,w-6,h-6);
  g.textAlign='center';g.fillStyle=COL[f.type];g.font='900 52px sans-serif';g.fillText(NAME[f.type],w/2,58);g.fillStyle='#fff';g.font='700 40px sans-serif';g.fillText(r?starStr(r.s)+'  BEST '+r.b+unit[f.type]:'NO RECORD YET',w/2,108);f.sign.t.needsUpdate=true};
 const post=new T3.MeshBasicMaterial({color:0x1a1430});
 const mkSign=(f,grp,y)=>{f.sign=txt(512,128,()=>{});const m=new T3.Mesh(new T3.PlaneGeometry(7,1.75),new T3.MeshBasicMaterial({map:f.sign.t,side:T3.DoubleSide,fog:false}));m.position.set(0,y,0);grp.add(m);
  const m2=m.clone();m2.rotation.y=Math.PI;m2.position.z=-.02;grp.add(m2);m.material.side=T3.FrontSide};
 const gantry=(grp,col,z)=>{const mm=new T3.MeshBasicMaterial({color:col});for(const sd of[-1,1]){const p=new T3.Mesh(new T3.BoxGeometry(.25,6,.25),post);p.position.set(sd*8.4,3,z);grp.add(p);const l=new T3.Mesh(new T3.BoxGeometry(.1,6,.1),mm);l.position.set(sd*8.24,3,z);grp.add(l)}
  const bar=new T3.Mesh(new T3.BoxGeometry(16.8,.18,.18),mm);bar.position.set(0,6,z);grp.add(bar)};
 const build=f=>{const g=new T3.Group(),col=new T3.Color(COL[f.type]);
  if(f.type==='trap'){gantry(g,col,0);mkSign(f,g,7.1);const line=new T3.Mesh(new T3.PlaneGeometry(16,.5),new T3.MeshBasicMaterial({color:col,transparent:true,opacity:.8}));line.rotation.x=-Math.PI/2;line.position.y=.06;g.add(line)}
  else if(f.type==='jump'){const v=[-RW,0,-RL, RW,0,-RL, -RW,RH,0, RW,RH,0, -RW,0,RL, RW,0,RL],ix=[0,2,1,1,2,3, 2,4,3,3,4,5, 0,4,2, 1,3,5];
   const ge=new T3.BufferGeometry();ge.setAttribute('position',new T3.Float32BufferAttribute(v,3));ge.setIndex(ix);const flat=ge.toNonIndexed();flat.computeVertexNormals();
   g.add(new T3.Mesh(flat,new T3.MeshLambertMaterial({color:0x6a4a2a,side:T3.DoubleSide,emissive:0x5a2806})));
   const e=[];const ln=(a,b)=>e.push(v[a*3],v[a*3+1]+.04,v[a*3+2],v[b*3],v[b*3+1]+.04,v[b*3+2]);ln(0,2);ln(2,4);ln(1,3);ln(3,5);ln(2,3);ln(0,1);ln(4,5);
   for(let q=1;q<4;q++)for(const sd of[-1,1]){const z=sd*RL*(1-q/4),y=RH*q/4+.04;e.push(-RW*.7,y,z,0,y+RH/RL*.9,z-sd*.9, 0,y+RH/RL*.9,z-sd*.9,RW*.7,y,z)}
   const lg=new T3.BufferGeometry();lg.setAttribute('position',new T3.Float32BufferAttribute(e,3));g.add(new T3.LineSegments(lg,new T3.LineBasicMaterial({color:col})));
   const km=new T3.MeshBasicMaterial({color:col}),len=Math.hypot(RL,RH),an=Math.atan2(RH,RL);for(const sx of[-1,1])for(const sz of[-1,1]){const k=new T3.Mesh(new T3.BoxGeometry(.22,.16,len),km);k.position.set(sx*RW,RH/2+.05,sz*RL/2);k.rotation.x=sz*an;g.add(k)}const lip=new T3.Mesh(new T3.BoxGeometry(RW*2,.14,.3),km);lip.position.set(0,RH+.05,0);g.add(lip);
   const s=new T3.Group();s.position.set(9.4,0,0);const p=new T3.Mesh(new T3.BoxGeometry(.2,4,.2),post);p.position.y=2;s.add(p);mkSign(f,s,4.6);s.rotation.y=-Math.PI/5;g.add(s)}
  else{gantry(g,col,-SW);gantry(g,col,SW);const s=new T3.Group();s.position.z=-SW;mkSign(f,s,7.1);s.position.y=1.5;g.add(s);const s2=new T3.Group();s2.position.y=1.5;s2.position.z=SW;mkSign2(f,s2);g.add(s2);
   for(const sd of[-1,1]){const l=new T3.Mesh(new T3.PlaneGeometry(.3,SW*2),new T3.MeshBasicMaterial({color:col,transparent:true,opacity:.55}));l.rotation.x=-Math.PI/2;l.position.set(sd*7.7,.06,0);g.add(l)}}
  g.position.set(f.x,0,f.z);if(!f.ax)g.rotation.y=Math.PI/2;g.visible=false;sc.add(g);f.grp=g;board(f)};
 function mkSign2(f,grp){const m=new T3.MeshBasicMaterial({map:f.sign.t,fog:false});const a=new T3.Mesh(new T3.PlaneGeometry(7,1.75),m);a.position.y=7.1;grp.add(a);const b=a.clone();b.rotation.y=Math.PI;b.position.z=-.02;grp.add(b)}
 for(const f of FE)build(f);
 // ---------------------------------------------------------------- results
 const toast=document.createElement('div');toast.id='feat-hud';toast.style.cssText='position:fixed;left:50%;top:214px;transform:translateX(-50%);z-index:29;pointer-events:none;display:none;text-align:center;font:900 20px/1.3 system-ui,sans-serif;letter-spacing:.1em;color:#fff;text-shadow:0 0 12px #000,0 2px 4px #000;white-space:nowrap';document.body.appendChild(toast);
 let toastT=0,last=null;
 const show=(h,t)=>{toast.innerHTML=h;toast.style.display='block';toastT=t};
 const AC=[['feat3','Three Stars','Earn 3 stars on any street feat.',()=>Object.values(REC).some(r=>r.s>=3)],['feat12','City Sweep','Earn a star on 12 different street feats.',()=>Object.values(REC).filter(r=>r.s>0).length>=12]];
 try{const P_=window.__plus;if(P_&&P_.AC){for(const a of AC)P_.AC.push(a);if(P_.lab)P_.lab()}}catch(e){}
 const finish=(f,val)=>{val=Math.round(val);const m=marks(f),n=val>=m[2]?3:val>=m[1]?2:val>=m[0]?1:0,old=REC[f.id]||{b:0,s:0},rec=val>old.b,gain=Math.max(0,n-old.s);
  let xp=gain*30;if(!xp&&rec&&old.b>0&&n>0)xp=10;
  if(rec||gain){REC[f.id]={b:Math.max(val,old.b),s:Math.max(n,old.s)};store();board(f)}
  show('<span style="font-size:12px;color:'+COL[f.type]+'">'+NAME[f.type]+'</span><br>'+val+unit[f.type]+'  <span style="color:#ffd24a">'+starStr(n)+'</span><br><span style="font-size:11px;font-weight:700">'+(rec&&old.b?'NEW RECORD  ·  ':'')+(n<3?'next star '+m[n]+unit[f.type]:'maxed')+(xp?'  ·  +'+xp+' XP':'')+'</span>',3);
  if(xp){try{PRG.xp(xp)}catch(e){}}
  try{if(n&&window.__fun)window.__fun.event(NAME[f.type],n*60,COL[f.type])}catch(e){}
  try{sfx(n?'cash':'hit',2)}catch(e){}
  try{const P_=window.__plus;for(const a of AC)if(a[3]()&&P_&&P_.S&&!P_.S.ach[a[0]]){P_.S.ach[a[0]]=1;say('🏆 ACHIEVEMENT  '+a[1]+' — '+a[2],'#ffd24a')}}catch(e){}
  last={id:f.id,type:f.type,val,stars:n,xp}};
 // ---------------------------------------------------------------- per frame
 const J={air:0,y:0,vy:0,x0:0,z0:0,f:null,offy:0};
 let px=0,pz=0,ph=0,pcdm=100,near=[],nt=0;
 const car=()=>run&&!onFoot&&!inShop&&!BT&&!PLN&&!FLY&&Math.abs(TER.cy)<1&&!(window.__hwFlags&&window.__hwFlags.hi);
 dzTick.push(dt=>{try{
  dt=Math.min(dt,.05);if(toastT>0){toastT-=dt;if(toastT<=0)toast.style.display='none'}
  nt-=dt;if(nt<=0){nt=.4;near=FE.filter(f=>{const d=Math.hypot(f.x-pl.x,f.z-pl.z);f.grp.visible=d<520;return d<140})}
  const x=pl.x,z=pl.z,h=pl.h,v=Math.abs(pl.v||0),jumpd=Math.hypot(x-px,z-pz)>30,dh=Math.atan2(Math.sin(h-ph),Math.cos(h-ph)),hit=typeof cdm==='number'&&cdm<pcdm-1;
  const ox=px,oz=pz;px=x;pz=z;ph=h;pcdm=cdm;
  if(!car()||jumpd){J.air=0;J.y=0;for(const f of FE)f.run=null;return}
  if(J.air){J.vy-=G*dt;J.y+=J.vy*dt;if(J.y<=0){J.air=0;J.y=0;const d=Math.hypot(x-J.x0,z-J.z0);try{window.__feel&&window.__feel.add(.35+Math.min(.3,d/200))}catch(e){}if(J.f)finish(J.f,d);J.f=null}}
  let ground=0;
  for(const f of near){f.cool=Math.max(0,f.cool-dt);
   const s=(f.ax?z:x)-f.s,os=(f.ax?oz:ox)-f.s,lat=(f.ax?x:z)-f.c,crossed=(os<0&&s>=0)||(os>0&&s<=0);
   if(f.type==='trap'){if(crossed&&Math.abs(lat)<9&&!f.cool&&v>8){f.cool=6;finish(f,v*3.6)}}
   else if(f.type==='jump'){if(!J.air&&Math.abs(lat)<RW){if(Math.abs(s)<RL)ground=Math.max(ground,RH*(1-Math.abs(s)/RL));
      if(crossed&&v>12){J.air=1;J.y=RH;J.vy=v*RH/RL*1.1;J.x0=x;J.z0=z;J.f=f;ground=0}}}
   else{const inside=Math.abs(s)<SW&&Math.abs(lat)<9;
    if(!f.run){if(inside&&Math.abs(os)>=SW&&!f.cool)f.run={side:Math.sign(os),pts:0}}
    else{if(inside){if(v>15)f.run.pts+=Math.min(1.6,Math.abs(dh)/Math.max(dt,.001))*v*dt*.42;if(hit){f.run=null;f.cool=3;show('<span style="color:#ff6b6b">SWERVE FAILED — hit</span>',1.6)}else{show('<span style="font-size:12px;color:'+COL.swerve+'">SWERVE ZONE · weave at speed</span><br>'+Math.round(f.run.pts)+' pts',.3)}}
     else{const done=Math.abs(lat)<9&&Math.sign(s)===-f.run.side,p=f.run.pts;f.run=null;f.cool=4;if(done)finish(f,p)}}}}
  if(!J.air)J.y=ground;
 }catch(e){window.__feats.err++;if(window.__feats.err===1)console.warn('[feats+] tick',e)}});
 // lift the car and camera while on a ramp or in the air
 const v0=view;view=function(dt){cam.position.y-=J.offy;J.offy=0;v0.apply(this,arguments);try{if(J.y>0&&car()&&pm){pm.position.y+=J.y;if(J.air)pm.rotation.x+=Math.atan2(J.vy,Math.max(8,Math.abs(pl.v)))*.6*Math.sign(pl.v||1);J.offy=J.y*(mode===1?1:.7);cam.position.y+=J.offy}}catch(e){}};
 try{const b0=EV.blips;EV.blips=function(blip){b0.apply(this,arguments);try{for(const f of FE)if(Math.hypot(f.x-pl.x,f.z-pl.z)<600)blip(f.x,f.z,COL[f.type],2.6,'d')}catch(e){}}}catch(e){}
 try{const m0=EV.map;EV.map=function(g){m0.apply(this,arguments);try{for(const f of FE){g.fillStyle=COL[f.type];g.beginPath();g.arc(f.x,f.z,4,0,7);g.fill()}}catch(e){}}}catch(e){}
 window.__feats={FE,REC,marks,finish,J,flight,get last(){return last},err:0};
 console.log('[feats+] '+FE.length+' street feats placed');
}catch(e){console.warn('[feats+] disabled:',e)}})();
