// NEON DRIVE 0.6.3 — STREET EVENTS AND A CITY THAT NOTICES.
// One event at a time appears nearby; ignore it or take it. XP only. Alt+N turns events off.
(()=>{'use strict';try{
 const T3=THREE,cfg={on:(()=>{try{return localStorage.getItem('nd_ev')!=='0'}catch(e){return true}})()};
 const say=(t,c)=>{try{msg(t,c)}catch(e){}},xp=n=>{try{PRG.xp(n)}catch(e){}},R=Math.random,pick_=a=>a[R()*a.length|0];
 const stars=()=>{let s=Math.min(3,heat|0);try{if(window.__wp)s=Math.max(s,window.__wp.lvl|0)}catch(e){}return s};
 const SS={done:(()=>{try{return JSON.parse(localStorage.getItem('nd_evs')||'{}')||{}}catch(e){return{}}})()};
 const count=k=>{SS.done[k]=(SS.done[k]|0)+1;try{localStorage.setItem('nd_evs',JSON.stringify(SS.done))}catch(e){}};
 // ---------------------------------------------------------------- DJ lines and news
 const cap=document.createElement('div');cap.id='djcap';cap.style.cssText='position:fixed;left:50%;bottom:calc(var(--b,0px) + 134px);transform:translateX(-50%);z-index:28;pointer-events:none;display:none;font:700 13px system-ui,sans-serif;color:#ffd9f7;background:rgba(8,3,20,.78);border-left:3px solid #ff2bd6;padding:5px 12px;border-radius:4px;max-width:min(560px,90vw);text-align:center';document.body.appendChild(cap);
 let capT=0,djCool=0,lastLine='';
 const where=()=>{try{const w=window.__streets.where();if(w>=0)return window.__streets.streets[w].name}catch(e){}return'downtown'};
 const car=()=>(CARS[ci]&&CARS[ci][0])||'something fast';
 const LINES={
  wreck:['Somebody just folded a {car} on {st}. Walk it off, choom.','Scrap report: one {car}, very flat, on {st}.','That {car} on {st} is modern art now.'],
  stars:['Cops are swarming {st}. Whoever you are, keep moving.','Scanner says a {car} is making friends with the police near {st}.','Traffic advisory: avoid {st}, unless you like sirens.'],
  escape:['And just like that, the heat loses a {car}. Respect.','Police near {st} are looking very confused right now.','Ghost on wheels. {st} never saw a thing.'],
  spray:['Fresh paint near {st}. Nobody ask questions.','New colour, same trouble. Looking good out there.'],
  feat:['Three stars on {st}! That {car} can move.','Somebody is showing off near {st}. We approve.','Camera clubs on {st} just got the shot of the week.'],
  event:['Word is someone on {st} gets things done.','Street talk: that {car} is one to call.','{st} owes somebody a drink tonight.'],
  rain:['Wet roads tonight. Brake early, live longer.']};
 const dj=kind=>{if(djCool>0)return;const l=LINES[kind];if(!l)return;let t;for(let i=0;i<6;i++){t=pick_(l);if(t!==lastLine)break}lastLine=t;t=t.replace(/\{car\}/g,car()).replace(/\{st\}/g,where());cap.textContent='📻 '+t;cap.style.display='block';capT=6;djCool=14};
 // ---------------------------------------------------------------- road follower for event cars
 const DV=[[0,-1],[1,0],[0,1],[-1,0]],LIMN=N-2;
 const open=(x,z)=>!blkd(x,z);
 const okSeg=(i,j,d)=>{const a=i+DV[d][0],b=j+DV[d][1];if(Math.abs(a)>LIMN||Math.abs(b)>LIMN)return false;for(let k=1;k<8;k++)if(!open((i+DV[d][0]*k/8)*P,(j+DV[d][1]*k/8)*P))return false;return true};
 const roadSpot=(min,max)=>{for(let t=0;t<60;t++){const a=R()*6.283,r=min+R()*(max-min),x=pl.x+Math.cos(a)*r,z=pl.z+Math.sin(a)*r,i=Math.round(x/P),j=Math.round(z/P);const d=R()*4|0;if(Math.abs(i)>LIMN||Math.abs(j)>LIMN||!okSeg(i,j,d))continue;
   const s=(.3+R()*.4)*P,cx=i*P+DV[d][0]*s,cz=j*P+DV[d][1]*s;const dd=Math.hypot(cx-pl.x,cz-pl.z);if(dd<min*.8||dd>max*1.2)continue;return{i,j,d,s,x:cx,z:cz}}return null};
 const mkCar=(idx,sp,spd)=>{const m=mkc(CARS[idx]);sc.add(m);return{m,idx,i:sp.i,j:sp.j,d:sp.d,s:sp.s,v:spd,h:sp.d*Math.PI/2,x:sp.x,z:sp.z,px:sp.x,pz:sp.z,goal:null}};
 const moveCar=(c,dt)=>{c.s+=c.v*dt;while(c.s>=P){c.s-=P;c.i+=DV[c.d][0];c.j+=DV[c.d][1];
    let opts=[c.d,(c.d+1)&3,(c.d+3)&3].filter(d=>okSeg(c.i,c.j,d));if(!opts.length)opts=[(c.d+2)&3];
    if(c.goal){const g=c.goal();opts.sort((u,v)=>Math.hypot((c.i+DV[u][0])*P-g[0],(c.j+DV[u][1])*P-g[1])-Math.hypot((c.i+DV[v][0])*P-g[0],(c.j+DV[v][1])*P-g[1]));c.d=opts[0]}
    else c.d=opts[0]===c.d&&R()<.55?c.d:pick_(opts)}
  const lx=c.i*P+DV[c.d][0]*c.s,lz=c.j*P+DV[c.d][1]*c.s,h=c.d*Math.PI/2,k=Math.min(1,7*dt);
  c.h+=Math.atan2(Math.sin(h-c.h),Math.cos(h-c.h))*k;c.px+=(lx+Math.cos(h)*4-c.px)*k;c.pz+=(lz+Math.sin(h)*4-c.pz)*k;c.x=c.px;c.z=c.pz;c.m.position.set(c.x,0,c.z);c.m.rotation.y=-c.h};
 const pool=CARS.map((c,i)=>i).filter(i=>{const c=CARS[i];return c&&c[8]>=40&&c[3]<=5&&c[11]!==13&&!/bus|police|truck|tank|heli|plane|boat|ambul|fire|taxi|van\b/i.test(c[0])});
 // ---------------------------------------------------------------- shared props
 const beam=(col)=>{const m=new T3.Mesh(new T3.CylinderGeometry(1.6,1.6,44,14,1,true),new T3.MeshBasicMaterial({color:col,transparent:true,opacity:.22,side:T3.DoubleSide,depthWrite:false,blending:T3.AdditiveBlending,fog:false}));m.position.y=22;sc.add(m);return m};
 const person=col=>{const g=new T3.Group(),b=new T3.MeshBasicMaterial({color:col}),s=new T3.MeshBasicMaterial({color:0xd9a37a}),d=new T3.MeshBasicMaterial({color:0x14101f});
  const add=(w,h,dd,x,y,m)=>{const q=new T3.Mesh(new T3.BoxGeometry(w,h,dd),m);q.position.set(x,y,0);g.add(q);return q};add(.2,.8,.22,-.13,.4,d);add(.2,.8,.22,.13,.4,d);add(.55,.7,.3,0,1.15,b);add(.3,.3,.3,0,1.68,s);const arm=add(.14,.7,.16,.4,1.5,b);arm.rotation.z=-.7;g.userData.arm=arm;sc.add(g);return g};
 const panel=document.createElement('div');panel.id='evhud';panel.style.cssText='position:fixed;left:50%;top:266px;transform:translateX(-50%);z-index:28;pointer-events:none;display:none;font:800 13px/1.35 system-ui,sans-serif;letter-spacing:.08em;color:#fff;text-align:center;text-shadow:0 0 8px #000,0 2px 4px #000;white-space:nowrap';document.body.appendChild(panel);
 let E=null,next=25,lastKind='';
 const drop_=o=>{if(o&&o.parent)o.parent.remove(o)};
 const end=(win,text,pts)=>{if(!E)return;for(const k of['car','rival'])if(E[k])drop_(E[k].m);for(const k of['beam','who','crate']){drop_(E[k]);if(E[k])E[k].traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material)o.material.dispose()})}
  if(win){xp(pts);count(E.kind);say(text+'  ·  +'+pts+' XP','#00ff9c');try{sfx('cash')}catch(e){}dj('event');check()}else if(text)say(text,'#ff9a3c');
  E=null;panel.style.display='none';next=40+R()*45};
 // ---------------------------------------------------------------- the four events
 const KIND={
  fare:{name:'HOT FARE',col:'#fcee0a',hex:0xfcee0a,
   make(){const s=roadSpot(70,200);if(!s)return null;const h=s.d*Math.PI/2,x=s.x+Math.cos(h)*6.6,z=s.z+Math.sin(h)*6.6;const who=person(0xfcee0a);who.position.set(x,0,z);const b=beam(0xfcee0a);b.position.set(x,22,z);return{x,z,who,beam:b,st:0,t:75,hint:'a rider is waving — stop beside them'}},
   tick(E,dt){const d=Math.hypot(pl.x-E.x,pl.z-E.z);
    if(E.st===0){E.who.userData.arm.rotation.z=-.7+Math.sin(T*7)*.35;E.t-=dt;if(d<9&&Math.abs(pl.v)<3){let s=roadSpot(380,820);if(!s)return end(false,'The rider walked off');E.st=1;E.dx=s.x;E.dz=s.z;E.who.visible=false;const dist=Math.abs(s.x-pl.x)+Math.abs(s.z-pl.z);E.t=dist/15+10;E.tips=0;E.near0=nears();E.cdm0=cdm;E.beam.position.set(s.x,22,s.z);E.x=s.x;E.z=s.z;say('"Step on it!"  Near misses earn tips.','#fcee0a');try{sfx('door')}catch(e){}}else if(E.t<=0||d>600)end(false,'The rider found another lift');return'HOT FARE · '+Math.round(d)+' m'}
    E.t-=dt;const n=nears()-E.near0;E.tips=Math.max(0,n*6-Math.max(0,Math.round(E.cdm0-cdm)));
    if(d<11&&Math.abs(pl.v)<5)return end(true,'FARE DELIVERED',50+Math.round(Math.max(0,E.t))*2+E.tips);
    if(E.t<=0)return end(false,'Too slow — the rider bailed');return'HOT FARE · '+Math.round(d)+' m · '+Math.ceil(E.t)+' s'+(E.tips?' · tips +'+E.tips:'')}},
  thief:{name:'CAR THIEF',col:'#ff3b5c',hex:0xff3b5c,
   make(){const s=roadSpot(90,170);if(!s)return null;const c=mkCar(pick_(pool),s,21);c.goal=()=>[c.x*2-pl.x,c.z*2-pl.z];return{car:c,x:c.x,z:c.z,beam:beam(0xff3b5c),hp:100,hit:0,box:0,t:90,hint:'ram the thief or box them in'}},
   tick(E,dt){const c=E.car;c.v+=((E.hp>50?22:18)-c.v)*Math.min(1,dt);moveCar(c,dt);E.x=c.x;E.z=c.z;E.beam.position.set(c.x,22,c.z);E.t-=dt;E.hit=Math.max(0,E.hit-dt);
    const d=Math.hypot(pl.x-c.x,pl.z-c.z),rel=Math.hypot(Math.sin(pl.h)*pl.v-Math.sin(c.h)*c.v,-Math.cos(pl.h)*pl.v+Math.cos(c.h)*c.v);
    if(d<3.4&&!onFoot){if(rel>5&&!E.hit){E.hit=.9;E.hp-=Math.min(55,18+rel*1.6);try{carHit(Math.min(14,rel*.5),(R()-.5)*2,-2);fxBurst('spark',c.x,.7,c.z,14)}catch(e){}pl.v*=.8;c.v*=.7}const k=(3.4-d)/(d||1);pl.x+=(pl.x-c.x)*k;pl.z+=(pl.z-c.z)*k}
    if(d<8&&Math.abs(pl.v-c.v)<6){E.box+=dt;c.v=Math.max(8,c.v-dt*4)}else E.box=Math.max(0,E.box-dt*.5);
    if(E.hp<=0||E.box>=6)return end(true,E.hp<=0?'THIEF STOPPED':'THIEF BOXED IN',110);
    if(d>420||E.t<=0)return end(false,'The thief got away');return'CAR THIEF · '+Math.round(d)+' m · damage '+Math.round(100-Math.max(0,E.hp))+'%'+(E.box>0?' · boxing '+Math.ceil(6-E.box):'')+' · '+Math.ceil(E.t)+' s'}},
  tail:{name:'TAIL JOB',col:'#7cf4ff',hex:0x7cf4ff,
   make(){const s=roadSpot(45,90);if(!s)return null;const c=mkCar(pick_(pool),s,11);return{car:c,x:c.x,z:c.z,beam:beam(0x7cf4ff),st:0,hold:0,sus:0,lost:0,t:45,hint:'follow without being noticed: 12 to 60 m'}},
   tick(E,dt){const c=E.car;moveCar(c,dt);E.x=c.x;E.z=c.z;E.beam.position.set(c.x,22,c.z);const d=Math.hypot(pl.x-c.x,pl.z-c.z);
    if(E.st===0){E.t-=dt;if(d<60){E.st=1;E.t=80}else if(E.t<=0||d>500)end(false,'The mark slipped out of town');return'TAIL JOB · get within 60 m ('+Math.round(d)+' m)'}
    E.t-=dt;const good=d>=12&&d<=60;if(good)E.hold+=dt;E.sus=Math.max(0,E.sus+(d<12?dt*.45:d<22&&Math.abs(pl.v)>24?dt*.3:-dt*.12));E.lost=d>90?E.lost+dt:0;
    if(E.sus>=1)return end(false,'MADE — the mark saw you');if(E.lost>4||E.t<=0)return end(false,'You lost the mark');
    if(E.hold>=30)return end(true,'TAIL COMPLETE',100);
    return'TAIL JOB · '+Math.round(d)+' m · '+(good?'good distance':'too '+(d<12?'close':'far'))+' · '+Math.ceil(30-E.hold)+' s left'+(E.sus>.05?' · suspicion '+Math.round(E.sus*100)+'%':'')}},
  drop:{name:'SUPPLY DROP',col:'#7dff6a',hex:0x7dff6a,
   make(){const s=roadSpot(180,330);if(!s)return null;const g=new T3.Group(),box=new T3.Mesh(new T3.BoxGeometry(1.6,1.2,1.6),new T3.MeshBasicMaterial({color:0x1f7a33})),band=new T3.Mesh(new T3.BoxGeometry(1.68,.2,1.68),new T3.MeshBasicMaterial({color:0x7dff6a}));
    const chute=new T3.Mesh(new T3.SphereGeometry(3,14,8,0,6.283,0,1.25),new T3.MeshBasicMaterial({color:0xfff2b0,side:T3.DoubleSide}));chute.position.y=3.6;g.add(box,band,chute);g.userData.chute=chute;g.position.set(s.x,70,s.z);sc.add(g);
    const b=beam(0x7dff6a);b.position.set(s.x,22,s.z);const r=roadSpot(300,480);let rival=null;if(r){rival=mkCar(pick_(pool),r,0);rival.goal=()=>[s.x,s.z];moveCar(rival,.001)}return{x:s.x,z:s.z,crate:g,beam:b,rival,fall:0,wait:4,hint:'reach the crate before the rival does'}},
   tick(E,dt){E.fall+=dt;const y=Math.max(.7,70-E.fall*3.4);E.crate.position.y=y;E.crate.userData.chute.visible=y>.8;E.crate.rotation.y+=dt*.6;
    const d=Math.hypot(pl.x-E.x,pl.z-E.z);let rd=1e9;if(E.rival){E.wait-=dt;const r=E.rival;rd=Math.hypot(r.x-E.x,r.z-E.z);if(E.wait<=0){r.v+=(17-r.v)*Math.min(1,dt);if(rd<14&&y<3)r.v=17;if(rd>6)moveCar(r,dt)}}
    if(y<3&&d<7)return end(true,'CRATE SECURED',rd<120?120:80);
    if(y<3&&rd<10)return end(false,'A rival grabbed the crate');
    if(E.fall>75||d>800)return end(false,'The crate was gone when the street crews arrived');
    return'SUPPLY DROP · '+Math.round(d)+' m'+(y>3?' · landing in '+Math.ceil((y-.7)/3.4)+' s':' · ON THE GROUND')+(E.rival?' · rival '+Math.round(rd)+' m':'')}}};
 const nears=()=>{try{return window.__fun.L.tot.near|0}catch(e){return 0}};
 const AC=[['ev3','Local Legend','Complete 3 street events.',()=>total()>=3],['evall','Jack of All Trades','Complete each kind of street event.',()=>Object.keys(KIND).every(k=>SS.done[k]>0)]];
 const total=()=>Object.values(SS.done).reduce((a,b)=>a+b,0);
 function check(){try{const P_=window.__plus;for(const a of AC)if(a[3]()&&P_&&P_.S&&!P_.S.ach[a[0]]){P_.S.ach[a[0]]=1;say('🏆 ACHIEVEMENT  '+a[1]+' — '+a[2],'#ffd24a')}}catch(e){}}
 try{const P_=window.__plus;if(P_&&P_.AC){for(const a of AC)P_.AC.push(a);if(P_.lab)P_.lab()}}catch(e){}
 const busy=()=>{try{if(!cfg.on||onFoot||inShop||BT||PLN||FLY||GAR.on||FLR.on||stars()>0)return true;if(window.__race&&window.__race.K.st)return true;if(typeof RACE!=='undefined'&&RACE.K&&RACE.K.st)return true;
   if(window.__story&&window.__story.act)return true;if(window.__act&&window.__act.J.st)return true}catch(e){}return Math.abs(pl.x)>LIMN*P||Math.abs(pl.z)>LIMN*P};
 const start=kind=>{if(E)end(false,'');const k=KIND[kind],o=k.make();if(!o)return false;E=Object.assign(o,{kind});lastKind=kind;say('STREET EVENT · '+k.name+' — '+o.hint,k.col);try{sfx('door')}catch(e){}return true};
 // ---------------------------------------------------------------- the city notices: scattering pedestrians, DJ lines
 // the game keeps its own panic() private, so this repeats it on the shared pedestrian list
 const scatter=(x,z,r)=>{for(let i=0;i<150&&i<PED.length;i++){const p=PED[i];if(p.dead||p.cm||Math.hypot(p.x-x,p.z-z)>=r)continue;p.sp=3.4;p.sg=(p.pa?p.z-z:p.x-x)>=0?1:-1;p.idle=0;p.chat=0;p.hh=undefined}};
 let pstar=0,pcdm=100,pfeat=null,pcol=null,pedT=0;
 try{const h0=horn;horn=function(){const r=h0.apply(this,arguments);try{if(!onFoot&&run)scatter(pl.x,pl.z,15)}catch(e){}return r}}catch(e){}
 try{const k0=breakdown;breakdown=function(){const r=k0.apply(this,arguments);dj('wreck');return r}}catch(e){}
 dzTick.push(dt=>{try{
  if(!run){panel.style.display='none';return}dt=Math.min(dt,.1);
  djCool=Math.max(0,djCool-dt);if(capT>0){capT-=dt;if(capT<=0)cap.style.display='none'}
  const s=stars();if(s>pstar&&s>=2)dj('stars');else if(pstar>=2&&s===0&&Math.hypot(pl.x-4,pl.z-130)>3)dj('escape');pstar=s;
  const f=window.__feats&&window.__feats.last;if(f&&f!==pfeat){pfeat=f;if(f.stars===3)dj('feat')}
  const col=CARS[ci][1];if(pcol&&pcol[0]===ci&&pcol[1]!==col)dj('spray');pcol=[ci,col];
  pedT-=dt;if(pedT<=0){pedT=.35;if(!onFoot&&Math.abs(pl.v)>24)try{scatter(pl.x+Math.sin(pl.h)*10,pl.z-Math.cos(pl.h)*10,8)}catch(e){}}
  if(E){if(onFoot||inShop||BT||PLN||FLY||stars()>=3||(window.__race&&window.__race.K.st)){end(false,'Street event abandoned');return}
   const t=KIND[E.kind].tick(E,dt);if(E&&t){panel.style.display='block';panel.innerHTML='<span style="color:'+KIND[E.kind].col+'">'+t+'</span>'}}
  else if(!busy()&&Math.abs(pl.v)>3){next-=dt;if(next<=0){const ks=Object.keys(KIND).filter(k=>k!==lastKind);if(!start(pick_(ks)))next=8}}
 }catch(e){window.__events.err++;if(window.__events.err===1)console.warn('[events+] tick',e);try{end(false,'')}catch(x){E=null}}});
 try{const b0=EV.blips;EV.blips=function(blip){b0.apply(this,arguments);try{if(E){blip(E.x,E.z,KIND[E.kind].col,6,'d',1);if(E.rival)blip(E.rival.x,E.rival.z,'#ff3b5c',4,'d',1)}}catch(e){}}}catch(e){}
 try{const m0=EV.map;EV.map=function(g){m0.apply(this,arguments);try{if(E){g.fillStyle=KIND[E.kind].col;g.beginPath();g.arc(E.x,E.z,8,0,7);g.fill()}}catch(e){}}}catch(e){}
 try{const r0=reset;reset=function(){end(false,'');return r0.apply(this,arguments)}}catch(e){}
 try{const b1=bust;bust=function(){end(false,'');return b1.apply(this,arguments)}}catch(e){}
 addEventListener('keydown',e=>{if(e.altKey&&(e.key==='n'||e.key==='N')){e.preventDefault();e.stopImmediatePropagation();cfg.on=!cfg.on;if(!cfg.on)end(false,'');try{localStorage.setItem('nd_ev',cfg.on?'1':'0')}catch(x){}say('STREET EVENTS '+(cfg.on?'ON':'OFF'),'#7cf4ff')}},true);
 window.__events={cfg,KIND,start,end,dj,SS,pool,roadSpot,get E(){return E},set next(v){next=v},err:0};
 console.log('[events+] street events ready, '+pool.length+' event cars');
}catch(e){console.warn('[events+] disabled:',e)}})();
