/* NEON DRIVE classic · FUN+ (p90) · plain script, loaded after mp-plus.js and before clean-plus.js; js/game.js is unchanged. Original code only.
   1. STYLE: a combo meter. The game's own car-to-car collision is a 4 m circle around each centre, so a close pass is a pass with the centres 4.05-6.8 m apart, alongside, at a closing speed over 14 m/s. Slides (needs REALISTIC or SIM driving: the model reports the drift angle), close passes of traffic at speed and oncoming-lane
      passes score points; every event raises the multiplier (x1..x8); after 2.6 s without a new event the combo is banked as street-cred XP.
      Wrecking the car (condition drop / hard stop) loses the unbanked points. Close passes refill a little nitro.
   2. DAILY: three challenges that change every local calendar day (same three for everyone on the same date), progress saved in localStorage 'nd_daily',
      a DAILY button (in the MENU row) and a small panel. Finishing one gives XP, finishing all three gives a bonus and a streak counter.
   3. Six extra achievements are appended to the existing ACHIEVEMENTS list.
   Rewards are street-cred XP and achievements only. NO cash or credits are awarded (the economy is deliberately untouched).
   Everything is try/catch'd: if a game internal is missing the script logs a warning and the game runs unchanged. */
(()=>{try{
 if(typeof dzTick==='undefined'||typeof AI==='undefined'||typeof pl==='undefined'){console.warn('[fun+] skipped: game internals missing');return}
 const doc=document;
 const ok=()=>typeof run!=='undefined'&&run&&!(typeof inShop!=='undefined'&&inShop);
 const flying=()=>(typeof FLY!=='undefined'&&FLY)||(typeof BT!=='undefined'&&BT)||(typeof PLN!=='undefined'&&PLN)||(typeof PCH!=='undefined'&&PCH);
 const driving=()=>ok()&&!onFoot&&!flying()&&typeof ci!=='undefined'&&CARS[ci]&&!pl.dead;
 const xp=n=>{try{if(typeof PRG!=='undefined'&&PRG.xp)PRG.xp(n)}catch(e){}};
 const toast=(t,c)=>{try{msg(t,c)}catch(e){}};
 // ---------------------------------------------------------------- persistent state
 const dayKey=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
 const L=(()=>{const d={tot:{drift:0,near:0,banked:0,best:0,combo:0},day:'',prog:{},done:{},streak:0,lastFull:'',full:0};
  try{const o=JSON.parse(localStorage.getItem('nd_daily')||'{}');Object.assign(d,o);d.tot=Object.assign({drift:0,near:0,banked:0,best:0,combo:0},o.tot||{})}catch(e){}return d})();
 let dirty=0,saveT=0;const save=()=>{try{localStorage.setItem('nd_daily',JSON.stringify(L))}catch(e){}dirty=0};
 // ---------------------------------------------------------------- daily challenge pool (seeded by the date)
 const seed=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return()=>{h+=0x6D2B79F5;let t=Math.imul(h^h>>>15,1|h);t^=t+Math.imul(t^t>>>7,61|t);return((t^t>>>14)>>>0)/4294967296}};
 const KINDS=[
  ['drift','Sideways','Score {n} drift points',[500,900,1500],'pts'],
  ['near','Close Calls','Pass traffic closely {n} times',[6,10,16],''],
  ['speed','Top End','Reach {n} km/h',[150,190,230],'kmh'],
  ['dist','Road Trip','Drive {n} km',[2,4,7],'km'],
  ['bank','Show-off','Bank {n} style points in one day',[1200,2400,4000],'pts'],
  ['combo','Chain Reaction','Reach a x{n} multiplier',[3,4,6],'']];
 let chal=[];
 const build=()=>{const r=seed('nd-'+dayKey()),pool=KINDS.slice(),out=[];
  for(let i=0;i<3;i++){const k=pool.splice(Math.floor(r()*pool.length),1)[0],tier=Math.min(2,Math.floor(r()*2.4)+(i===2?1:0));const n=k[3][tier];out.push({id:k[0],name:k[1],text:k[2].replace('{n}',n),n,xp:[90,140,220][tier]})}
  chal=out};
 const rollDay=()=>{const d=dayKey();if(L.day===d)return;
  const y=new Date(Date.now()-864e5),yk=y.getFullYear()+'-'+String(y.getMonth()+1).padStart(2,'0')+'-'+String(y.getDate()).padStart(2,'0');
  if(L.lastFull!==yk&&L.lastFull!==d)L.streak=0;
  L.day=d;L.prog={};L.done={};dirty=1;build();lab()};
 // ---------------------------------------------------------------- live run stats
 const R={pts:0,mult:1,chain:0,idle:0,lastTxt:'',lastCol:'#ff4fd8',lostT:0,bankT:0,bankTxt:'',near:new Map(),prevCdm:100,prevV:0,hit:0,dist:0};
 const addProg=(k,v,mode)=>{if(!L.day)return;if(mode==='max')L.prog[k]=Math.max(L.prog[k]||0,v);else L.prog[k]=(L.prog[k]||0)+v;dirty=1};
 const event=(txt,pts,col)=>{R.chain++;R.mult=Math.min(8,1+Math.floor(R.chain/3));R.pts+=pts;R.idle=2.6;R.lastTxt=txt;R.lastCol=col||'#ff4fd8';
  L.tot.combo=Math.max(L.tot.combo,R.mult);addProg('combo',R.mult,'max')};
 const bank=()=>{if(R.pts<=0){R.chain=0;R.mult=1;return}
  const total=Math.round(R.pts*R.mult);L.tot.banked+=total;L.tot.best=Math.max(L.tot.best,total);addProg('bank',total);
  const x=Math.max(1,Math.floor(total/40));xp(x);R.bankTxt='STYLE +'+total+'  ('+x+' XP)';R.bankT=3.2;toast('STYLE banked  '+total+' pts  ·  +'+x+' XP','#ff9bf0');
  R.pts=0;R.chain=0;R.mult=1;R.idle=0;dirty=1};
 const lose=()=>{if(R.pts>25){R.bankTxt='COMBO LOST';R.bankT=2;toast('COMBO LOST  ('+Math.round(R.pts*R.mult)+' pts)','#ff6b6b')}R.pts=0;R.chain=0;R.mult=1;R.idle=0};
 // ---------------------------------------------------------------- HUD (appears only while a combo is live)
 const hud=doc.createElement('div');hud.id='fun-hud';
 hud.style.cssText='position:fixed;left:50%;top:158px;transform:translateX(-50%);z-index:29;pointer-events:none;text-align:center;font:800 15px/1.15 system-ui,sans-serif;letter-spacing:.1em;color:#ff4fd8;text-shadow:0 0 10px rgba(255,79,216,.7),0 2px 4px #000;display:none';
 doc.body.appendChild(hud);
 // ---------------------------------------------------------------- daily panel + button
 const btn=doc.createElement('button');btn.style.cssText='position:fixed;left:430px;top:96px;z-index:30;font:700 11px/1 system-ui,sans-serif;letter-spacing:.1em;color:#7cf4ff;background:rgba(20,14,36,.78);border:1px solid #7cf4ff;border-radius:999px;padding:6px 12px;cursor:pointer;display:none';
 const pan=doc.createElement('div');pan.style.cssText='position:fixed;left:14px;top:126px;z-index:31;width:min(360px,calc(100vw - 28px));max-height:60vh;overflow:auto;background:rgba(10,6,22,.95);border:1px solid #7cf4ff;border-radius:12px;padding:12px 14px;color:#efe9ff;font:13px/1.4 system-ui,sans-serif;display:none';
 const nDone=()=>chal.filter(c=>L.done[c.id]).length;
 function lab(){btn.textContent='DAILY '+nDone()+'/'+(chal.length||3)}
 const val=c=>{const p=L.prog[c.id]||0;return c.id==='speed'?Math.round(p*3.6):c.id==='dist'?p/1000:p};
 const draw=()=>{pan.innerHTML='<div style="font:700 12px system-ui;letter-spacing:.14em;color:#7cf4ff;margin-bottom:2px">DAILY CHALLENGES · '+L.day+'</div><div style="color:#a79bd0;font-size:11px;margin-bottom:8px">Streak '+L.streak+' day'+(L.streak===1?'':'s')+' · best combo '+L.tot.best+' pts · style banked '+L.tot.banked+'</div>'+
   chal.map(c=>{const d=L.done[c.id],v=Math.min(c.n,val(c)),pc=Math.round(100*v/c.n);return '<div style="padding:7px 0;border-top:1px solid #1d3a52;opacity:'+(d?1:.85)+'"><b style="color:'+(d?'#7cff9b':'#7cf4ff')+'">'+(d?'✔ ':'◇ ')+c.name+'</b> <span style="float:right;color:#a79bd0">+'+c.xp+' XP</span><br><span style="color:#a79bd0">'+c.text+'</span><div style="height:5px;border-radius:3px;background:#1a1236;margin-top:4px"><div style="height:5px;border-radius:3px;width:'+pc+'%;background:'+(d?'#7cff9b':'#7cf4ff')+'"></div></div></div>'}).join('')+
   '<div style="margin-top:8px;color:#a79bd0;font-size:11px">New challenges at local midnight. Rewards are street-cred XP only. Drift points need REALISTIC or SIM driving (Alt+D).</div>'};
 btn.onclick=()=>{const o=pan.style.display==='none';pan.style.display=o?'block':'none';if(o)draw()};
 doc.body.appendChild(btn);doc.body.appendChild(pan);
 const checkDaily=()=>{for(const c of chal){if(L.done[c.id])continue;if(val(c)>=c.n){L.done[c.id]=1;dirty=1;xp(c.xp);toast('📅 DAILY  '+c.name+' complete  ·  +'+c.xp+' XP','#7cf4ff');lab();if(pan.style.display!=='none')draw();
   if(nDone()===chal.length&&L.lastFull!==L.day){L.lastFull=L.day;L.streak++;L.full++;xp(200);toast('📅 ALL DAILIES DONE  ·  streak '+L.streak+'  ·  +200 XP','#ffd24a')}}}};
 // ---------------------------------------------------------------- achievements (appended to the existing list)
 try{const P=window.__plus;if(P&&P.AC){P.AC.push(
  ['drift1','Sideways','Earn 500 drift points in total.',()=>L.tot.drift>=500],
  ['near25','Hair\'s Breadth','Pass traffic closely 25 times.',()=>L.tot.near>=25],
  ['combo6','Chain Reaction','Reach a x6 style multiplier.',()=>L.tot.combo>=6],
  ['style5k','Show-off','Bank 5,000 style points in total.',()=>L.tot.banked>=5000],
  ['daily1','Daily Driver','Finish a daily challenge.',()=>Object.values(L.done).some(Boolean)||L.full>0||L.streak>0],
  ['daily3','Full Sweep','Finish all three daily challenges in one day.',()=>L.full>0]);if(P.lab)P.lab()}}catch(e){}
 // ---------------------------------------------------------------- per frame
 const D=window.__drv;let drvAcc=0;
 dzTick.push((dt,t)=>{try{
  const on=ok();btn.style.display=on?'block':'none';if(!on&&pan.style.display!=='none')pan.style.display='none';
  if(!on)return;
  if(dt>.25)dt=.25;
  rollDay();
  if(!driving()){if(R.pts>0)bank();hud.style.display='none';return}
  const v=Math.abs(pl.v||0),cdm_=typeof cdm==='number'?cdm:100;
  // crash detection: condition drop or a hard stop from speed without braking
  const brk=(typeof K!=='undefined')&&(K.s||K.arrowdown||K[' ']);
  const crashed=cdm_<R.prevCdm-1.5||(R.prevV>16&&v<R.prevV*.55&&!brk);
  R.prevCdm=cdm_;R.prevV=v;
  if(crashed&&(R.pts>0||R.chain>0)){lose()}
  // stats for the dailies and achievements
  R.dist+=v*dt;addProg('dist',v*dt);addProg('speed',v,'max');
  // 1. drift
  const b=D&&D.on&&D.active?(D.pr||0):0;
  if(b>.22&&v>12&&!crashed){const g=b*v*dt*2.6;R.pts+=g;L.tot.drift+=g;addProg('drift',g);if(R.idle<=0||R.lastTxt!=='DRIFT'){R.chain++;R.mult=Math.min(8,1+Math.floor(R.chain/3));L.tot.combo=Math.max(L.tot.combo,R.mult);addProg('combo',R.mult,'max')}R.idle=2.6;R.lastTxt='DRIFT';R.lastCol='#ff4fd8'}
  // 2. near misses
  if(v>20&&!crashed&&!(window.__hwFlags&&window.__hwFlags.on)){const sh=Math.sin(pl.h),ch=Math.cos(pl.h);
   for(let i=0;i<AI.length;i++){const a=AI[i];if(!a||a.wr)continue;const dx=a.x-pl.x,dz=a.z-pl.z;if(dx*dx+dz*dz>36*36)continue;
    const f=dx*sh-dz*ch,r=dx*ch+dz*sh;if(Math.abs(f)>6)continue;const dd=Math.hypot(dx,dz);if(dd<4.05||dd>6.8)continue;
    const last=R.near.get(a)||-9;if(t-last<3)continue;
    const ah=a.h||0,rvx=Math.sin(ah)*(a.v||0)-Math.sin(pl.h)*pl.v,rvz=-Math.cos(ah)*(a.v||0)+Math.cos(pl.h)*pl.v,rel=Math.hypot(rvx,rvz);
    if(rel<14)continue;
    R.near.set(a,t);const onc=Math.cos(ah-pl.h)<-.5;const p=Math.round((30+Math.min(80,rel))*(onc?1.5:1));
    L.tot.near++;addProg('near',1);event(onc?'ONCOMING PASS':'CLOSE CALL',p,onc?'#ffb347':'#7cf4ff');
    try{if(typeof pl.nit==='number'&&!pl.bst)pl.nit=Math.min(1,pl.nit+.05)}catch(e){}}
   if(R.near.size>80){for(const [k,tt] of R.near)if(t-tt>6)R.near.delete(k)}}
  // combo timer
  if(R.pts>0){R.idle-=dt;if(R.idle<=0)bank()}
  if(R.bankT>0)R.bankT-=dt;
  // HUD
  if(R.pts>0){hud.style.display='block';hud.innerHTML='<div style="font-size:11px;opacity:.85;color:'+R.lastCol+'">'+R.lastTxt+'</div><div>'+Math.round(R.pts)+(R.mult>1?'  <span style="color:#ffd24a">x'+R.mult+'</span>':'')+'</div><div style="height:3px;width:120px;margin:3px auto 0;background:rgba(255,255,255,.15);border-radius:2px"><div style="height:3px;width:'+Math.max(0,Math.min(100,R.idle/2.6*100))+'%;background:'+R.lastCol+';border-radius:2px"></div></div>'}
  else if(R.bankT>0){hud.style.display='block';hud.innerHTML='<div style="color:#9bffb0">'+R.bankTxt+'</div>'}
  else hud.style.display='none';
  // slow work
  drvAcc+=dt;if(drvAcc>.5){drvAcc=0;checkDaily()}
  saveT-=dt;if(saveT<=0){saveT=15;if(dirty)save()}}catch(e){if(!window.__fun.err)console.warn('[fun+] frame error',e);window.__fun.err=(window.__fun.err||0)+1}});
 addEventListener('beforeunload',()=>{if(dirty)save()});
 window.__fun={R,L,get chal(){return chal},bank,lose,event,err:0};
 rollDay();lab();
 console.log('[fun+] style combos + daily challenges ready');
}catch(e){console.warn('[fun+] disabled:',e)}})();
