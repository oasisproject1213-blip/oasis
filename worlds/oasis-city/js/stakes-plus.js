// NEON DRIVE 0.6.0 — UNBANKED REP. XP you earn also feeds a pot that is only yours once banked.
// Bank: enter or park at your garage / flat, join a car meet, or shake off a wanted level.
// Busted or wrecked: lose most of the pot (capped). Banked XP is never touched. XP only, no cash.
(()=>{'use strict';try{
 const KEY='nd_pot',CAPLOSS=600,LOSEF=.75;
 let pot=0,peak=0,wantT=0,bankedTot=0,banking=0,saveT=0,hudT=0,last='';
 const orig=PRG.xp.bind(PRG);
 const stars=()=>{let s=0;try{s=Math.min(3,heat|0)}catch(e){}try{if(window.__wp)s=Math.max(s,window.__wp.lvl|0)}catch(e){}return s};
 const mult=s=>.5+.25*s;
 const save=()=>{try{localStorage.setItem(KEY,JSON.stringify({p:Math.round(pot),w:stars()>0?1:0}))}catch(e){}};
 const say=(t,c)=>{try{msg(t,c)}catch(e){}};
 const give=n=>{banking=1;try{orig(n)}finally{banking=0}};
 const bank=(why,bonus)=>{const base=Math.floor(pot);if(base<1)return 0;const extra=Math.floor(base*(bonus||0)),tot=base+extra;pot=0;peak=0;bankedTot+=tot;give(tot);
  say('BANKED +'+tot+' XP  ·  '+why+(extra?'  (+'+extra+' bonus)':''),'#00ff9c');try{sfx('cash')}catch(e){}save();check(tot,why);return tot};
 const lose=why=>{const base=Math.floor(pot);peak=0;wantT=0;if(base<1)return 0;const lost=Math.min(CAPLOSS,Math.ceil(base*LOSEF)),keep=base-lost;pot=0;peak=0;if(keep>0)give(keep);
  say(why+' — lost '+lost+' unbanked XP'+(keep?', kept '+keep:''),'#ff003c');save();return lost};
 PRG.xp=function(n){orig(n);if(!banking&&n>0){pot+=Math.round(n*mult(stars()))}};
 // losing: busted, engine dead, or pressing reset while wanted (otherwise reset would be a free escape)
 try{const b0=bust;bust=function(){const r=b0.apply(this,arguments);lose('BUSTED');return r}}catch(e){}
 try{const k0=breakdown;breakdown=function(){const r=k0.apply(this,arguments);lose('WRECKED');return r}}catch(e){}
 try{const r0=reset;reset=function(){const w=stars()>0;const r=r0.apply(this,arguments);if(w)lose('RESET WHILE WANTED');return r}}catch(e){}
 // achievements
 const AC=[['bank500','Cashing Out','Bank 500 XP in one go.',()=>got.big],['hotrun','Hot Hands','Shake off 3 or more stars with XP on the line.',()=>got.hot]];
 const got={big:0,hot:0};
 function check(tot,why){if(tot>=500)got.big=1;if(why.indexOf('ESCAPED 3')===0||/ESCAPED [3-6]/.test(why))got.hot=1;try{const P=window.__plus;for(const a of AC)if(a[3]()&&P&&P.S&&!P.S.ach[a[0]]){P.S.ach[a[0]]=1;say('🏆 ACHIEVEMENT  '+a[1]+' — '+a[2],'#ffd24a')}}catch(e){}}
 try{const P=window.__plus;if(P&&P.AC){for(const a of AC)P.AC.push(a);if(P.lab)P.lab()}}catch(e){}
 // HUD pill
 const el=document.createElement('div');el.id='potpill';
 el.style.cssText='position:fixed;left:14px;top:calc(var(--t,0px) + 136px);z-index:29;pointer-events:none;display:none;padding:5px 10px;border-radius:8px;border:1px solid #fcee0a;background:rgba(6,4,18,.78);color:#fff;font:800 12px/1.35 system-ui,sans-serif;letter-spacing:.06em;max-width:230px';
 document.body.appendChild(el);
 const zone=()=>{try{
  if(GAR.on||FLR.on)return'GARAGE';
  if(!onFoot&&Math.abs(pl.v)<6&&typeof GA!=='undefined'&&GA.doorNear(14))return'GARAGE';
  const m=window.__st&&window.__st.meet;if(m&&m.on&&Math.hypot(pl.x-m.x,pl.z-m.z)<10&&(onFoot||Math.abs(pl.v)<4))return'CAR MEET'}catch(e){}return null};
 try{const b0=EV.blips;EV.blips=function(blip){b0.apply(this,arguments);try{if(pot>=60&&stars()===0&&window.GARX)blip(window.GARX.x,window.GARX.z,'#00ff9c',5,'d',1)}catch(e){}}}catch(e){}
 dzTick.push(dt=>{try{
  if(!run){el.style.display='none';return}
  dt=Math.min(dt,.25);const s=stars();
  if(s>0){wantT+=dt;peak=Math.max(peak,s);pot+=dt*s*(s+1)*.2}
  else{if(peak>0){if(wantT>4&&S.pol)bank('ESCAPED '+peak+'★',Math.min(.6,.1*peak));peak=0}wantT=0;
   const z=zone();if(z&&pot>=1)bank(z,0)}
  hudT-=dt;if(hudT<=0){hudT=.2;const p=Math.floor(pot);
   if(p<1){el.style.display='none';last=''}else{const t=s>0?'<span style="color:#ff5a7a">'+'★'.repeat(s)+' ×'+mult(s).toFixed(2)+' · lose the cops to bank</span>':'<span style="color:#00ff9c">bank at the garage or a car meet</span>';
    const h='<span style="color:#fcee0a">UNBANKED '+p+' XP</span><br><span style="font-size:10px;font-weight:600">'+t+'</span>';if(h!==last){el.innerHTML=h;last=h}el.style.borderColor=s>0?'#ff003c':'#fcee0a';el.style.display='block'}}
  saveT-=dt;if(saveT<=0){saveT=3;save()}
 }catch(e){window.__stakes.err++;if(window.__stakes.err===1)console.warn('[stakes+] tick',e)}});
 window.__stakes={get pot(){return pot},set pot(v){pot=v},get peak(){return peak},stars,bank,lose,got,get banked(){return bankedTot},err:0};
 addEventListener('beforeunload',save);
 // a reload while wanted counts as caught
 try{const j=JSON.parse(localStorage.getItem(KEY)||'null');if(j&&j.p>0){pot=Math.min(1e6,+j.p||0);if(j.w){pot=Math.max(0,pot-Math.min(CAPLOSS,Math.ceil(pot*LOSEF)))}}}catch(e){}
 console.log('[stakes+] unbanked rep ready');
}catch(e){console.warn('[stakes+] disabled:',e)}})();
