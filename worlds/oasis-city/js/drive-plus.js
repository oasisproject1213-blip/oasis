/* NEON DRIVE classic · DRIVE+ (p79) · plain script after street-plus.js; js/game.js is unchanged. Original code only.
   Replaces the arcade "point mass that turns on rails" with a small vehicle model, applied on top of the game's own drive() step:
     - engine: torque falls off with speed, 5 gears with a short torque cut on each up-shift, throttle and brake pedals ramp in (no instant 4 g stops)
     - tyres: front and rear axles each make a limited sideways force (saturating curve with a falling tail), so the car understeers when you
       over-steer into a corner, the rear steps out when you lift, brake hard in a turn or use the handbrake, and you can catch it by counter-steering
     - load transfer: braking loads the front, accelerating loads the rear; driven axle loses sideways grip when you use its traction (FWD pushes wide, RWD kicks out)
     - steering is speed-sensitive (full lock at parking speed, small angles on the motorway) with keyboard-friendly limits
     - body pitch and roll on the model, tyre smoke on wheelspin / hard slides, drift fills the nitro gauge a little
   Collisions, traffic rules, damage, nitro logic and everything else stay the game's own: the model reads the state before drive(), lets the game run,
   then re-integrates the motion from the model unless the game registered a crash that frame (then the game's result is kept and the slide is damped).
   Bikes (type 13) use the same model with bike parameters (short wheelbase, rear-wheel drive, always-on stability assist) and lean into corners; under ORIGINAL driving they keep the old handling (switch off with localStorage nd_bikes=0). Driving style (picker on the car-select screen, Alt+D, or the DRIVING button under MENU; setting nd_drvp): ORIGINAL (key 'arcade') = the game's original handling, REALISTIC (key 'balanced', default), SIM = weaker stability assist and a wider steering range. In a slide the chase camera swings part-way towards the direction of travel.
   Pure model is exposed as window.__drvPH for tests. Everything is wrapped in try/catch; on any internal error the original handling is restored. */
(()=>{
 const G=9.8,TAU=Math.PI*2;
 const clamp=(x,a,b)=>x<a?a:x>b?b:x,ss=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
 // ------------------------------------------------------------------ pure model
 // P: {top,a0,mu,L,drive:'f'|'r'|'a',heavy}   S: state   I: {st,thr,brk,hb,nit(0|1),pf}
 const mkState=()=>({dr:0,vf:0,vl:0,w:0,tp:0,bp:0,gear:0,cut:0,ax:0,ay:0,ws:0,slip:0,beta:0,h:0,x:0,z:0,hbp:0});
 const params=(c,u,dmf,tireMul,wet)=>{
  // c is a CARS row: [name,col1,col2,L,W,H,..,top(8),ac(9),handling(10),type(11)]
  const top=c[8]*(1+.06*(u&&u.eng||0))*dmf,gr=c[10]*(1+.08*(u&&u.tire||0)),L=Math.max(2.2,c[3]*.62);
  const nm=String(c[0]||'').toLowerCase(),ty=c[11];
  const drive=(ty===5||ty===12||ty===9||/rally|4x4|awd|6x6|monster/.test(nm))?'a':(ty===1||ty===3||ty===7||ty===16&&top>60)?'r':'f';
  let mu=clamp(.92+.2*gr,.95,1.22)*(wet?.93:1)*(tireMul||1);if(c[13]&&c[13].k==='hvr')mu*=.8;
  if(ty===13)return{top,a0:c[9]*dmf*.82,mu:mu*1.1,L:Math.max(1.35,c[3]*.66),drive:'r',heavy:0,len:c[3],bike:1}; // motorbike: short wheelbase, rear-wheel drive, sticky tyres
  return{top,a0:c[9]*dmf*.82,mu,L,drive,heavy:c[3]>5.6?1:0,len:c[3]};
 };
 // one frame: advances S by dt (sub-stepped). Returns S.
 const step=(S,P,I,dt)=>{
  const n=Math.max(1,Math.min(12,Math.ceil(dt/.01))),h=dt/n,L=P.L,a=.45*L,b=.55*L,k2=Math.max(1,.95*a*b)*(P.heavy?1.25:1);
  const mu=P.mu,top=P.top,topN=top*(I.nit?(I.pf?1.5:1.35):1);
  for(let i=0;i<n;i++){
   // pedals ramp in (throttle slower than brake), lift is quick
   S.tp+=((I.thr?1:0)-S.tp)*Math.min(1,h/((I.thr?.16:.07)));
   S.bp+=((I.brk?1:0)-S.bp)*Math.min(1,h/.08);
   S.hbp+=((I.hb?1:0)-S.hbp)*Math.min(1,h/.05);
   let vf=S.vf;const av=Math.abs(vf);
   // gears
   const frac=Math.max(0,vf)/topN,gi=Math.min(4,Math.floor(frac*5)),rp=clamp(frac*5-gi,0,1);
   if(gi>S.gear&&S.tp>.3&&vf>2)S.cut=.15;S.gear=gi;S.cut=Math.max(0,S.cut-h);
   // longitudinal command
   let thr=S.tp,brkCmd=0;
   const reversing=vf<-.5;
   if(I.dead)thr=0;
   if(reversing&&I.thr){brkCmd=Math.max(brkCmd,.8);thr=0}
   if(I.brk&&vf>.5)brkCmd=Math.max(brkCmd,S.bp);
   let aEng=0;
   if(thr>0&&vf>-.5){
    const nb=I.nit?(I.pf?2.4:1.9):1;
    aEng=P.a0*nb*(1.15-.06*gi)*(1+.16*(1-rp))*Math.max(-.6,1-Math.pow(Math.max(0,frac),1.8))*(S.cut>0?.12:1);
    if(frac>1)aEng=-(.25+.6*(frac-1)*P.a0)*1;
    aEng*=thr;
   }else if(I.brk&&vf<=.5&&!I.thr){ // reverse gear
    const rmax=Math.min(11,.3*top);aEng=-P.a0*.5*S.bp*Math.max(0,1-Math.pow(Math.abs(Math.min(0,vf))/rmax,1.5));
   }
   // axle loads (per unit mass, in accel units) with load transfer from the last step's acceleration
   const xf=clamp(.2*S.ax/G,-.22,.22),wf=clamp(b/L-xf,.25,.75),wr=1-wf;
   // traction: driven axle capacity
   const share=P.drive==='f'?[1,0]:P.drive==='r'?[0,1]:[.4,.6];
   let aDrive=aEng,ws=0;
   if(aEng>0){const cap=(P.drive==='f'?mu*G*wf:P.drive==='r'?mu*G*wr:mu*G*.92)*1.8*(I.nit?1.3:1)*(P.trk||1);if(aEng>cap){aDrive=cap;ws=1}}
   // brakes with front bias; ABS keeps each axle just inside its limit
   const Bcmd=brkCmd*mu*G*1.0;let bf=Math.min(.65*Bcmd,.95*mu*G*wf),br=Math.min(.35*Bcmd,.95*mu*G*wr);
   const hbF=S.hbp*(av>1?1:0);if(hbF>0)br+=hbF*.3*G;
   const sgn=vf>=0?1:-1;
   // resistances (coast): rolling + aero + engine braking, fade out under throttle
   const coast=.22+.0032*av*av*(38/Math.max(25,top))+.018*av+(P.heavy?.15:0);
   const resist=coast*(1-Math.min(1,thr*1.25));
   let aLong=aDrive-sgn*(bf+br)-sgn*resist;
   // standstill hold: no creeping, brakes hold the car
   if(av<.4&&aEng===0&&thr===0){S.vf=vf*Math.exp(-8*h);vf=S.vf;aLong=0;if(Math.abs(S.vl)<.6)S.vl*=Math.exp(-8*h)}
   // traction circle on each axle
   const fxF=share[0]*aDrive+(-bf*sgn)+0,fxR=share[1]*aDrive+(-br*sgn);
   const cF=Math.max(.45,Math.sqrt(Math.max(0,1-Math.pow(fxF/(mu*G*wf),2)))),cR0=Math.sqrt(Math.max(0,1-Math.pow(fxR/(mu*G*wr),2)));
   let cR=Math.max(.5,cR0);if(ws&&P.drive!=='f')cR=Math.max(.45,cR*.88);
   const hbGrip=hbF>0?(1-.74*hbF):1; // locked rear wheels slide
   // steering (speed-sensitive; keyboard friendly): full lock when slow, only what the tyres can use when fast
   const beta=Math.atan2(S.vl,Math.max(1,Math.abs(vf)));
   const dGrip=Math.atan((P.steerK||1.12)*mu*G*L/(vf*vf+4)),dLim=Math.min(.52,dGrip+(I.st*beta>0?1.6*Math.abs(beta):0));
   const del=I.st*dLim;
   // slip angles and axle forces
   const vfa=Math.max(Math.abs(vf),1.5),vlF=S.vl+a*S.w,vlR=S.vl-b*S.w;
   const vpF=vlF*Math.cos(del)-vf*Math.sin(del),vpR=vlR;
   const aF=Math.atan2(vpF,vfa),aR=Math.atan2(vpR,vfa);
   const tire=al=>Math.sin(1.3*Math.atan(8*al));
   // stability assist (like ESC): when the rear is sliding far past its peak the rear tyres get extra bite so a lift or a bump does not spin the car;
   // it is switched off while the handbrake is held and for a moment after, so deliberate drifts still work
   if(hbF>0)S.dr=1;else S.dr=Math.max(0,(S.dr||0)-h/1.2);
   const eff=(P.assist==null?1:P.assist)*(1-Math.min(1,S.dr));
   const rearBoost=1.04*(1+.5*eff*ss(.1,.32,Math.abs(aR)));
   const FyF=-mu*G*wf*cF*tire(aF)*Math.cos(del),FyR=-mu*G*wr*cR*rearBoost*hbGrip*tire(aR);
   // equations of motion (body frame)
   let dvl=FyF+FyR-vf*S.w,dw=(a*FyF-b*FyR)/k2-.25*S.w*(av<6?1:0);
   const vlN=S.vl+dvl*h,wN=S.w+dw*h;
   S.ay=FyF+FyR;S.slip=Math.max(Math.abs(aF),Math.abs(aR));
   vf+=(aLong+S.vl*S.w)*h;
   // low speed: kinematic bicycle (slip angles are meaningless near zero)
   const s=ss(2,3.6,Math.abs(vf)),wk=vf*Math.tan(del)/L;
   S.vl=vlN*s;S.w=wk*(1-s)+wN*s;
   S.vf=vf;S.ax=aLong;S.ws=ws?1:S.ws*.9;S.beta=Math.atan2(S.vl,Math.max(1,Math.abs(S.vf)));
   // pose
   S.h+=S.w*h;const sh=Math.sin(S.h),ch=Math.cos(S.h);
   S.x+=(sh*S.vf+ch*S.vl)*h;S.z+=(-ch*S.vf+sh*S.vl)*h;
  }
  return S;
 };
 const PH=window.__drvPH={mkState,params,step};
 if(!window.document||!window.THREE)return; // node test harness: stop here
 try{
 const miss=[];for(const [nm,f] of Object.entries({dzTick:()=>dzTick,pl:()=>pl,sc:()=>sc,CARS:()=>CARS,drive:()=>drive,view:()=>view,K:()=>K,U:()=>U,blkd:()=>blkd,carHit:()=>carHit,cam:()=>cam}))try{if(f()===undefined)miss.push(nm)}catch(e){miss.push(nm)}
 if(miss.length){console.warn('[drive+] skipped, missing:',miss.join(','));return}
 const PRE={arcade:{on:0},balanced:{on:1,assist:1,steerK:1.12},sim:{on:1,assist:.15,steerK:1.35}};
 const cfg=(()=>{let p='balanced';try{const q=localStorage.getItem('nd_drvp');if(PRE[q])p=q;else if(localStorage.getItem('nd_drv')==='0')p='arcade'}catch(e){}return{p}})();
 const D=window.__drv={preset:cfg.p,on:!!PRE[cfg.p].on,S:mkState(),P:null,active:0,crashes:0,err:0,ps:0,pr:0,smoke:0,bikes:(()=>{try{return localStorage.getItem('nd_bikes')!=='0'}catch(e){return true}})()};
 const eligible=()=>{try{return run&&!onFoot&&!inShop&&!pl.dead_&&!(typeof FLY!=='undefined'&&FLY)&&!(typeof BT!=='undefined'&&BT)&&!(typeof PLN!=='undefined'&&PLN)&&!(typeof PCH!=='undefined'&&PCH)&&!(typeof RID!=='undefined'&&RID)&&!(typeof ELV!=='undefined'&&ELV)&&!(typeof GAR!=='undefined'&&GAR.on)&&!(typeof FLR!=='undefined'&&FLR.on)&&CARS[ci]&&(CARS[ci][11]!==13||D.bikes)&&!(window.cdxOn)}catch(e){return false}};
 let lastCar=-1,P=null;
 const drive0=drive;
 const wet=()=>{try{return !!(S&&S.rain)}catch(e){return false}};
 drive=function(dt){
  if(!D.on||D.err>3||!eligible()){D.active=0;D.S.vl=D.S.w=0;D.S.vf=pl.v;D.S.tp=D.S.bp=0;return drive0(dt)}
  try{
   dt=Math.min(dt,.1);
   const c=CARS[ci],cd0=cdm,x0=pl.x,z0=pl.z,h0=pl.h,v0=pl.v,S_=D.S;
   if(ci!==lastCar||!P){lastCar=ci;P=D.P=params(c,U(),.6+.4*cdm/100,1,wet())}
   else{const dmf=.6+.4*cdm/100,t2=c[8]*(1+.06*(U().eng||0))*dmf;if(Math.abs(t2-P.top)>.01)P=D.P=params(c,U(),dmf,1,wet())}
   // resync: if something else moved/rotated the car (teleport, respawn, bust, reset) the stored state is stale
   const jump=Math.hypot(x0-S_.x,z0-S_.z)>3||Math.abs(((h0-S_.h+3*Math.PI)%TAU)-Math.PI)>.6||Math.abs(v0-S_.vf)>6;
   if(jump||!D.active){S_.vf=v0;S_.vl=0;S_.w=0;S_.h=h0;S_.x=x0;S_.z=z0;S_.tp=S_.bp=S_.hbp=0;S_.ax=0}
   // let the game run its own step (nitro, rules, collisions, damage, tickets)
   drive0(dt);
   D.active=1;
   const hb=!!K[' '],up=!!(K.w||K.arrowup)&&!pl.dead,dn=!!(K.s||K.arrowdown);
   const crashed=cdm<cd0-1e-6||(Math.abs(v0)>3&&Math.sign(v0)*pl.v<Math.abs(v0)*.62&&!dn&&!hb);
   const lw=(typeof lostW==='function')?lostW():0;
   const P2=Object.assign({},P,PRE[D.preset],{mu:P.mu*(.9+.1*cdm/100)*(1-.1*lw)});
   try{const TN=window.__tune;if(TN&&TN.active&&TN.active())TN.apply(P2)}catch(e){} // TUNE+ (optional): the player's own multipliers
   if(P.bike){P2.assist=Math.max(P2.assist==null?1:P2.assist,1.3);P2.steerK=(P2.steerK||1.12)*1.2} // a rider balances the bike: the stability assist stays on even in SIM
   if(crashed){
    // the game's collision result stands; damp the slide and keep the model consistent with it
    D.crashes++;S_.vf=pl.v;S_.vl*=.35;S_.w*=.4;S_.x=pl.x;S_.z=pl.z;S_.tp=S_.bp=0;
    if(Math.abs(S_.vf)>3&&Math.abs(h0-pl.h)<1e-9)pl.h=S_.h+S_.w*dt;
    S_.h=pl.h;return}
   // model step from the pre-drive state, with the inputs this frame (nitro flags were set by drive0)
   S_.h=h0;S_.x=x0;S_.z=z0;S_.vf=v0;
   step(S_,P2,{st:pl.st,thr:up,brk:dn,hb,nit:!!pl.bst,pf:!!pl.pf,dead:!!pl.dead},dt);
   // collision with buildings along the model path (the game checked its own path)
   let nx=S_.x,nz=S_.z,blocked=false;
   try{blocked=blkd(nx,nz)}catch(e){}
   // harbour: the game keeps cars on the quay, piers and moles with hbCl (not part of blkd); same rule for the model path
   try{if(!blocked&&typeof hbCl==='function'){const q=hbCl(x0,z0,nx,nz);if(Math.abs(q[0]-nx)>1e-6||Math.abs(q[1]-nz)>1e-6)blocked=true}}catch(e){}
   if(blocked){
    // fall back to the game's path/result and bleed the slide
    S_.x=pl.x;S_.z=pl.z;S_.vf=pl.v;S_.vl*=.3;S_.h=pl.h;
    D.pb=(D.pb||0)+1;return}
   pl.x=nx;pl.z=nz;pl.h=S_.h;pl.v=S_.vf;
   // drifting charges the nitro a little (the game does the same for handbrake turns)
   const sl=Math.abs(S_.beta);
   if(sl>.2&&Math.abs(S_.vf)>14&&typeof pl.nit==='number'&&!pl.bst)pl.nit=Math.min(1,pl.nit+.07*dt);
   // tyre smoke: wheelspin at launch, or a big slip angle at speed
   D.pr=sl;
   if((S_.ws&&S_.ax>2.5&&Math.abs(S_.vf)<12)||(sl>.22&&Math.abs(S_.vf)>9)||(hb&&Math.abs(S_.vf)>8)){
    D.smoke+=dt;if(D.smoke>.05&&typeof pfx==='function'){D.smoke=0;const sh=Math.sin(pl.h),ch=Math.cos(pl.h),Lh=(c[3]||4)*.38,Wh=(c[4]||1.8)*.42;
     for(const sd of[-1,1])pfx('bsmoke',pl.x-sh*Lh+ch*Wh*sd,.25,pl.z+ch*Lh+sh*Wh*sd,(Math.random()-.5)*.6,.5,(Math.random()-.5)*.6,.9,1.1)}}
  }catch(e){D.err++;if(D.err<=2)console.warn('[drive+] model error, falling back',e);D.active=0}
 };
 // ---- body pitch / roll on the model (added after the game placed it; the game lerps roll toward its own target every frame, so the old offset is removed first)
 const view0=view;let offZ=0,pX=0,rZ=0,camTh=0,camSm=0;
 const swing=th=>{ // rotate the chase camera about the car (position and orientation) by th radians around Y
  if(!th)return;const c=Math.cos(th),s=Math.sin(th),ox=cam.position.x-pl.x,oz=cam.position.z-pl.z;
  cam.position.x=pl.x+ox*c+oz*s;cam.position.z=pl.z-ox*s+oz*c;
  const q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),th);cam.quaternion.premultiply(q)};
 view=function(dt){
  try{if(pm)pm.rotation.z-=offZ}catch(e){}offZ=0;
  try{swing(-camTh)}catch(e){}camTh=0; // take our previous camera swing off so the game's own smoothing works on its own state
  view0(dt);
  try{ // in a slide the chase camera swings part-way towards the direction of travel so you can see where the car is really going
   if(D.on&&D.active&&mode===0&&!onFoot&&!inShop&&run){const b=clamp(D.S.beta,-.9,.9)*(Math.abs(D.S.vf)>6?1:0);camSm+=(b-camSm)*Math.min(1,4*dt);camTh=-camSm*.5;swing(camTh)}else camSm*=.9}catch(e){camTh=0}
  try{
   if(!D.on||!D.active||!pm||onFoot||inShop)return;
   const S_=D.S,ax=clamp(S_.ax,-10,8),ay=clamp(S_.vf*S_.w,-9,9),k=Math.min(1,9*dt);
   const big=CARS[ci]&&CARS[ci][3]>5.6?1.6:1,bike=CARS[ci]&&CARS[ci][11]===13;
   pX+=(clamp(ax*.0065*big,-.05,.045)-pX)*k;
   // cars roll outward a few degrees; a motorbike leans INTO the corner (lean angle from lateral acceleration, up to about 34 degrees)
   rZ+=((bike?-clamp(Math.atan(ay/G)*.9,-.6,.6):clamp(ay*.0072*big,-.075,.075))-rZ)*Math.min(1,(bike?9:7)*dt);
   pm.rotation.x+=pX;pm.rotation.z+=rZ;offZ=rZ;
  }catch(e){}
 };
 // ---- setting under the gear menu
 try{const set=document.getElementById('set');if(set&&!document.getElementById('drv-on')){const l=document.createElement('label');l.innerHTML='Realistic driving<input type="checkbox" id="drv-on">';set.appendChild(l);const cb=l.querySelector('input');cb.checked=D.on;cb.onchange=()=>{D.setPreset(cb.checked?'balanced':'arcade')}}}catch(e){}
 D.setPreset=p=>{if(!PRE[p])return;D.preset=p;D.on=!!PRE[p].on;D.active=0;try{localStorage.setItem('nd_drvp',p)}catch(e){}};
 D.cyclePreset=()=>{const k=Object.keys(PRE);D.setPreset(k[(k.indexOf(D.preset)+1)%k.length]);return D.preset};
 console.log('[drive+] realistic driving ready');
 }catch(e){console.warn('[drive+] disabled:',e)}
})();
