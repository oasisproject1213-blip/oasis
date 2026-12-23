/* NEON DRIVE classic · STORY+ (p76) · plain script after wanted-plus.js; js/game.js is unchanged. Original story, characters and dialogue.
   Four fixers stand on the pavement at fixed spots (radar blips, glowing beams). Stop beside one (or step up on foot) and a dialogue card opens.
   Choices (click, or keys 1 2 3) branch the story across three jobs and three endings:
     MIKA (courier broker, near the start)  ->  job 1 "Paper Crane": pick up a package, deliver it clean to DOC HOLLOW (west) or sell it to GLASS (east, brings 3 stars)
     DOC HOLLOW  (clean route)  ->  job 2 "Tail": follow a marked car, then call it in or take it out
     GLASS       (dirty route)  ->  job 2 "Hit": wreck the marked car within 150 s
     SPARROW (hacker, north) ->  job 3 "Blackout": four-checkpoint run, then choose: burn the data / sell it to the army (5+ stars) / leak it to the city
   Rewards are street-cred XP only (PRG.xp, which feeds the game's existing perk points on K). No cash or credits.
   Progress is saved in localStorage 'nd_story'; the STORY button (left, under ACHIEVEMENTS) shows it and can restart the story.
   Everything is wrapped in try/catch; a missing game internal logs a warning and the game runs unchanged. */
(()=>{try{
 const miss=[];for(const [n,f] of Object.entries({dzTick:()=>dzTick,AI:()=>AI,pl:()=>pl,sc:()=>sc,msg:()=>msg,P:()=>P,crime:()=>crime,tileCull:()=>tileCull}))try{if(f()===undefined)miss.push(n)}catch(e){miss.push(n)}
 if(miss.length){console.warn('[story+] skipped, missing:',miss.join(','));return}
 const T3=THREE,rnd=Math.random;
 const ok=()=>typeof run!=='undefined'&&run&&!(typeof inShop!=='undefined'&&inShop);
 const D=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 // ------------------------------------------------------------------ state
 const ST=(()=>{const d={flags:{},done:{},ending:null,met:{}};try{const o=JSON.parse(localStorage.getItem('nd_story')||'{}');if(o&&typeof o==='object')Object.assign(d,o)}catch(e){}if(!d.flags)d.flags={};if(!d.done)d.done={};if(!d.met)d.met={};return d})();
 const save=()=>{try{localStorage.setItem('nd_story',JSON.stringify(ST))}catch(e){}};
 const xp=n=>{try{PRG.xp(n)}catch(e){}try{msg('+'+n+' STREET CRED XP','#fcee0a')}catch(e){}};
 const pt=(i,j)=>({x:i*P+9.5,z:j*P+P/2});     // pavement spot on the east side of a north-south road, middle of a block
 const FX={
  mika:{name:'MIKA',role:'Courier broker',col:0xff3cac,css:'#ff3cac',p:pt(0,1)},
  doc:{name:'DOC HOLLOW',role:'Garage fixer',col:0x00ff9c,css:'#00ff9c',p:pt(-8,3)},
  glass:{name:'GLASS',role:'Dock boss',col:0xff7a1a,css:'#ff7a1a',p:pt(15,-8)},
  sparrow:{name:'SPARROW',role:'Hacker',col:0x2ff3ff,css:'#2ff3ff',p:pt(-2,-9)}};
 const PICKUP=pt(5,-3);
 const CPS=[{x:-160,z:-480},{x:160,z:-480},{x:160,z:-800},{x:-160,z:-800}];
 // ------------------------------------------------------------------ dialogue data
 // choice: [label, nodeId | function]; a function returns nothing and runs the action; null closes
 const N={};const I=(id,who,t,c)=>{N[id]={who,t,c}};
 I('mika0','mika','Courier work. Boring, quick, and the cops pretend not to see it. A package waits at the white crane stand, east of here. Get it to Doc Hollow, out west, before it goes cold.',[['Take the job',()=>startJob('m1')],['What is in it?','mika0b'],['Later',null]]);
 I('mika0b','mika','Nobody who asks lives long enough to enjoy the answer. Take the job or take a walk.',[['Take the job',()=>startJob('m1')],['Later',null]]);
 I('mika_busy','mika','The crane is still waiting. Pick it up, drop it, do not look inside.',[['Keep going',null],['Drop the job',()=>failJob('You dropped the job.')]]);
 I('mika_clean','mika','Doc says the package arrived dry. You are the kind of driver I will remember. Sparrow is hunting someone with your reflexes, north of the river of signs. Go and see.',[['Thanks, Mika',null]]);
 I('mika_dirty','mika','Glass paid you triple and now my phone is quiet. I will pretend we have never met. Sparrow does not care who you sold to. Go north.',[['Understood',null]]);
 I('mika_end','mika','The city is still loud. That is all I ask of a story.',[['Take care',null]]);
 I('m1_branch','mika','Package secured? Good. Two doors open. Doc Hollow is clean money, west. But a man called Glass pinged me, east docks, triple pay. I never heard it. Your call.',
   [['Doc Hollow: clean run, west',()=>{act.dest='doc';ST.flags.betray=0;nextStep()}],['Glass: triple pay, east',()=>{act.dest='glass';ST.flags.betray=1;try{heat=Math.max(heat,3);window.__wit&&window.__wit.known()}catch(e){}try{msg('GLASS DOGS TIPPED THE POLICE','#ff5a5a')}catch(e){}nextStep()}]]);
 I('doc_cold','doc','You went to Glass. I do not do business with the man who sells my deliveries. Walk away.',[['Fair enough',null]]);
 I('doc_wait','doc','Mika is the one who hands out the first job. Come back with her package.',[['Will do',null]]);
 I('doc0','doc','The package is on my bench and it is not what Mika thinks it is. Someone is running Glass\'s courier around the grid. Tail the marked car for a minute. Stay between 15 and 70 metres: too close and he bolts, too far and he is gone.',[['Mark the car',()=>startJob('m2a')],['Not yet',null]]);
 I('doc_busy','doc','Stay on his tail. Fifteen to seventy metres.',[['Keep going',null],['Drop the job',()=>failJob('You dropped the job.')]]);
 I('doc_done','doc','Good work. Go see Sparrow. She is the one who reads the city.',[['On my way',null]]);
 I('m2a_end','doc','He stopped at a loading bay. Call it in and I get a quiet word with the cops, or you can take the car out and Glass loses a runner.',[['Call it in',()=>{ST.flags.m2='report';finish('m2',500)}],['Take the car out',()=>{ST.flags.m2='wreck';act.steps.splice(act.i+1,0,{k:'kill',time:45},{k:'fn',f:()=>{try{crime(120)}catch(e){}finish('m2',750)}});nextStep()}]]);
 I('glass_pre','glass','Come back when you have something to sell.',[['Sure',null]]);
 I('glass0','glass','You sold me the package, so you are family. One of Doc\'s runners drives a marked car through the grid. Wreck it before it gets home. A hundred and fifty seconds.',[['Mark the car',()=>startJob('m2b')],['Not yet',null]]);
 I('glass_busy','glass','The clock is running. Ram it until it stops.',[['Keep going',null],['Drop the job',()=>failJob('You dropped the job.')]]);
 I('glass_done','glass','Docks remember who pays. Sparrow wants you. I would listen.',[['Later, Glass',null]]);
 I('glass_cold','glass','Do I know you? No. Then why are you here?',[['Wrong dock',null]]);
 I('sp_wait','sparrow','You are not on my list yet. Finish what Doc or Glass hands you first.',[['Understood',null]]);
 I('sp0','sparrow','I read the grid for a living. Tonight I want a blackout run: four junctions in order, a hundred and fifty seconds, so I can log the response. Then come back and decide what happens to the data.',[['Start the run',()=>startJob('m3')],['Not yet',null]]);
 I('sp_busy','sparrow','Four junctions, in order. The clock is running.',[['Keep going',null],['Drop the job',()=>failJob('You dropped the job.')]]);
 I('sp_end','sparrow','The data is on the table: police timings, army routes and one dead man\'s ledger. Burn it, sell it to the army, or leak it to the city. Whatever you pick, I am gone by morning.',
   [['Burn it',()=>ending('burn')],['Sell it to the army',()=>ending('sell')],['Leak it to the city',()=>ending('leak')]]);
 const EPI={burn:'You burned it. No one learns anything, and for a week the city sleeps better than it should. Mika never asks.',
  sell:'You sold it. The army paid in favours and then in sirens. Somewhere east a hangar door is opening for you.',
  leak:'You leaked it. By morning every screen in the city reads the same headline, and the street is finally loud.'};
 I('sp_done','sparrow','',[['Take care',null]]);
 // ------------------------------------------------------------------ mission runner
 let act=null;                                    // {id,steps,i,kind,...}
 const hud=document.createElement('div');hud.style.cssText='position:fixed;right:10px;top:176px;z-index:30;max-width:240px;padding:6px 10px;border-radius:10px;font:700 12px/1.35 system-ui,sans-serif;letter-spacing:.05em;color:#e8f4ff;background:rgba(10,6,22,.8);border:1px solid #fcee0a;display:none';document.body.appendChild(hud);
 const ringG=new T3.RingGeometry(.88,1,48).rotateX(-Math.PI/2);
 const addM=(c,o)=>new T3.MeshBasicMaterial({color:c,transparent:true,opacity:o,blending:T3.AdditiveBlending,depthWrite:false});
 const mkBeam=(col,h,rr)=>{const g=new T3.Group(),b=new T3.Mesh(new T3.CylinderGeometry(rr||1,rr||1,h,14,1,true),addM(col,.2));b.position.y=h/2;const r=new T3.Mesh(ringG,addM(col,.9));r.scale.setScalar(3.2);r.position.y=.2;g.add(b);g.add(r);g.userData.r=r;return g};
 const goalG=mkBeam(0xfcee0a,70,1.4);goalG.visible=false;sc.add(goalG);
 const goalAt=p=>{if(!p){goalG.visible=false;return}goalG.visible=true;goalG.position.set(p.x,0,p.z)};
 let target=null,tmark=null;                      // marked AI car
 const markCar=(col)=>{let best=null,bd=170;for(const a of AI){if(a.wr||a.pol||!a.m||a.x>9e4)continue;const d=D(a,pl);if(d>25&&d<bd){bd=d;best=a}}
  if(!best){for(const a of AI){if(a.wr||a.pol||!a.m||a.x>9e4)continue;const d=D(a,pl);if(d<400){best=a;break}}}
  if(!best)return false;target=best;tmark=new T3.Mesh(new T3.ConeGeometry(.8,1.8,4).rotateX(Math.PI),addM(col,.95));tmark.position.y=4.2;best.m.add(tmark);target.__sp=D(best,pl);act.lastT={x:best.x,z:best.z};return true};
 const unmark=()=>{try{if(tmark&&tmark.parent)tmark.parent.remove(tmark)}catch(e){}tmark=null;target=null};
 const setHud=(t,sub)=>{hud.style.display='block';hud.innerHTML=t+(sub?'<br><span style="font-weight:500;letter-spacing:0;color:#fcee0a">'+sub+'</span>':'')};
 const endAct=()=>{act=null;unmark();goalAt(null);hud.style.display='none'};
 const failJob=why=>{if(!act)return;const w=why||'Job failed.';endAct();try{msg('JOB FAILED — '+w,'#ff5a5a')}catch(e){}closeDlg()};
 const finish=(id,xpN)=>{ST.done[id]=1;save();endAct();if(xpN)xp(xpN);try{msg('JOB COMPLETE','#fcee0a')}catch(e){}check();closeDlg()};
 const ending=k=>{ST.ending=k;ST.done.m3=1;let n=600;if(k==='sell'){n=900;try{heat=3.9;if(window.__wp)__wp.bump(60)}catch(e){}try{msg('THE ARMY PAID — AND NOTICED','#ff5a5a')}catch(e){}}
  else if(k==='leak'){n=800;try{news('CITY LEAK: police timings and a dead man\'s ledger are on every screen')}catch(e){}}save();endAct();xp(n);check();closeDlg();try{msg('STORY ENDING — '+k.toUpperCase(),'#fcee0a')}catch(e){}};
 // step kinds: goto{p,r,slow,time,label} choice{node} tail{sec} kill{time} cps{time} fn{f}
 const JOBS={
  m1:()=>[{k:'goto',p:PICKUP,r:7,slow:1,time:240,label:'Collect the package at the white crane stand',done:()=>{try{heat=Math.max(heat,1.1);window.__wit&&window.__wit.known()}catch(e){}try{msg('PACKAGE SECURED — someone saw you','#fcee0a')}catch(e){}}},
    {k:'choice',node:'m1_branch'},
    {k:'goto',dyn:()=>act.dest==='glass'?FX.glass.p:FX.doc.p,r:7,slow:1,time:300,label:()=>act.dest==='glass'?'Deliver to GLASS (east docks)':'Deliver to DOC HOLLOW (west)'},
    {k:'fn',f:()=>finish('m1',act.dest==='glass'?750:400)}],
  m2a:()=>[{k:'fn',f:()=>{if(!markCar(0xfcee0a)){failJob('No car nearby to mark. Try again in traffic.');return}nextStep()}},{k:'tail',sec:60},{k:'choice',node:'m2a_end'}],
  m2b:()=>[{k:'fn',f:()=>{if(!markCar(0xff3b3b)){failJob('No car nearby to mark. Try again in traffic.');return}nextStep()}},{k:'kill',time:150},{k:'fn',f:()=>{ST.flags.m2='hit';try{crime(120)}catch(e){}finish('m2',700)}}],
  m3:()=>[{k:'cps',time:150},{k:'goto',p:FX.sparrow.p,r:7,slow:1,time:90,label:'Return to SPARROW'},{k:'choice',node:'sp_end'}]};
 const startJob=id=>{closeDlg();act={id,steps:JOBS[id](),i:-1,kind:null};nextStep()};
 const nextStep=()=>{if(!act)return;act.i++;const s=act.steps[act.i];if(!s){endAct();return}act.cur=s;act.kind=s.k;act.t=s.time||s.sec||0;act.c=0;act.cp=0;act.lost=0;
  if(s.k==='goto'){act.label=typeof s.label==='function'?s.label():s.label;act.t=s.time;act.goal=s.dyn?s.dyn():s.p;goalAt(act.goal)}
  else if(s.k==='choice'){goalAt(null);openNode(s.node,1)}
  else if(s.k==='tail'){act.label='Tail the marked car: stay 15 to 70 m behind';goalAt(null)}
  else if(s.k==='kill'){act.label='Wreck the marked car (ram it)';goalAt(null)}
  else if(s.k==='cps'){act.label='Blackout run: checkpoint 1 of '+CPS.length;goalAt(CPS[0])}
  else if(s.k==='fn'){s.f()}};
 const tickAct=dt=>{
  if(!act)return;const s=act.cur;if(!s)return;
  if(typeof pl.dead!=='undefined'&&pl.dead){failJob('you went down');return}
  if(act.lp&&Math.hypot(pl.x-act.lp.x,pl.z-act.lp.z)>300){act.lp=null;failJob('you were busted');return}act.lp={x:pl.x,z:pl.z};
  if(s.k==='goto'){act.t-=dt;const g=act.goal,d=Math.hypot(pl.x-g.x,pl.z-g.z);setHud('JOB · '+act.label,(d|0)+' m · '+Math.max(0,act.t|0)+' s');
   if(d<s.r&&(!s.slow||Math.abs(pl.v)<8||onFoot)){if(s.done)s.done();nextStep()}else if(act.t<=0)failJob('time ran out')}
  else if(s.k==='cps'){act.t-=dt;const g=CPS[act.cp],d=Math.hypot(pl.x-g.x,pl.z-g.z);setHud('JOB · '+act.label,(d|0)+' m · '+Math.max(0,act.t|0)+' s');
   if(d<14){act.cp++;try{msg('CHECKPOINT '+act.cp+'/'+CPS.length,'#2ff3ff')}catch(e){}if(act.cp>=CPS.length)nextStep();else{act.label='Blackout run: checkpoint '+(act.cp+1)+' of '+CPS.length;goalAt(CPS[act.cp])}}else if(act.t<=0)failJob('time ran out')}
  else if(s.k==='tail'||(s.k==='kill'&&target)){
   if(!target||(target.x>9e4)){failJob('target lost');return}
   const jump=act.lastT?Math.hypot(target.x-act.lastT.x,target.z-act.lastT.z):0;act.lastT={x:target.x,z:target.z};if(jump>120){failJob('the target vanished');return}
   const d=D(target,pl);
   if(s.k==='tail'){if(d>=15&&d<=70){act.c+=dt}else{act.lost+=(d>70?dt:0)}if(d>150||act.lost>14){failJob('you lost him');return}
    setHud('JOB · '+act.label,'followed '+Math.min(s.sec,act.c|0)+'/'+s.sec+' s · '+(d<15?'TOO CLOSE':d>70?'FALLING BEHIND':'good range')+' · '+(d|0)+' m');
    if(act.c>=s.sec)nextStep()}
   else{act.t-=dt;setHud('JOB · '+act.label,(d|0)+' m · '+Math.max(0,act.t|0)+' s');if(target.wr||(target.dm??100)<=0){unmark();nextStep()}else if(act.t<=0)failJob('time ran out');else if(d>260)failJob('he got away')}}
  else if(s.k==='kill'&&!target){nextStep()}};
 // after the m2a wreck branch finishing, nextStep from a manual kill has no more steps -> handled in tickAct via finish
 // ------------------------------------------------------------------ fixers (visuals, radar, talk)
 const figs={};
 const bodyG=new T3.CylinderGeometry(.34,.42,1.35,10),headG=new T3.SphereGeometry(.26,12,10),visG=new T3.BoxGeometry(.4,.08,.1);
 for(const [k,f] of Object.entries(FX)){const g=mkBeam(f.col,40,.9);const bm=new T3.MeshStandardMaterial({color:0x14101e,roughness:.6,metalness:.3,emissive:f.col,emissiveIntensity:.18});
  const b=new T3.Mesh(bodyG,bm);b.position.y=.95;const h=new T3.Mesh(headG,new T3.MeshStandardMaterial({color:0x2a2236,roughness:.5}));h.position.y=1.85;const v=new T3.Mesh(visG,new T3.MeshBasicMaterial({color:f.col}));v.position.set(0,1.88,.24);
  g.add(b);g.add(h);g.add(v);g.position.set(f.p.x,0,f.p.z);sc.add(g);figs[k]=g}
 // ------------------------------------------------------------------ dialogue card
 const dlg=document.createElement('div');dlg.style.cssText='position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:36;width:min(520px,calc(100vw - 28px));background:rgba(10,6,22,.94);border:1px solid #fcee0a;border-radius:12px;padding:12px 14px;color:#efe9ff;font:13px/1.5 system-ui,sans-serif;display:none;box-shadow:0 0 28px #0008';document.body.appendChild(dlg);
 let cur=null,away=true,openedBy=null,coolT=0;
 const closeDlg=()=>{dlg.style.display='none';cur=null};
 const pick=i=>{if(!cur)return;const c=N[cur].c[i];if(!c)return;const a=c[1];cur=null;dlg.style.display='none';if(typeof a==='function')a();else if(a)openNode(a,0)};
 const openNode=(id,force)=>{const n=N[id];if(!n)return;cur=id;const f=FX[n.who];let t=n.t;if(id==='sp_done')t=EPI[ST.ending]||'';
  dlg.innerHTML='<div style="font:800 11px system-ui;letter-spacing:.16em;color:'+f.css+'">'+f.name+' · '+f.role.toUpperCase()+'</div><div style="margin:6px 0 10px">'+t+'</div>'+n.c.map((c,i)=>'<button data-i="'+i+'" style="display:block;width:100%;text-align:left;margin:4px 0;padding:7px 10px;border-radius:8px;border:1px solid #2b1c52;background:#1b1138;color:#efe9ff;font:600 13px system-ui;cursor:pointer"><span style="color:'+f.css+'">'+(i+1)+'</span>  '+c[0]+'</button>').join('');
  dlg.querySelectorAll('button').forEach(b=>b.onclick=()=>pick(+b.dataset.i));dlg.style.display='block'};
 addEventListener('keydown',e=>{if(!cur)return;const k=e.key;if(k>='1'&&k<='9'){const i=+k-1;if(N[cur].c[i]){pick(i);e.stopImmediatePropagation();e.preventDefault()}}else if(k==='Escape'){if(act&&act.cur&&act.cur.k==='choice')return;closeDlg();e.stopImmediatePropagation()}},true);
 const entry=w=>{const d=ST.done,fl=ST.flags,a=act&&act.id;
  if(w==='mika'){if(a==='m1')return'mika_busy';if(!d.m1)return'mika0';if(d.m3)return'mika_end';return fl.betray?'mika_dirty':'mika_clean'}
  if(w==='doc'){if(a==='m2a')return'doc_busy';if(fl.betray)return d.m1?'doc_cold':'doc_wait';if(!d.m1)return'doc_wait';if(!d.m2)return'doc0';return'doc_done'}
  if(w==='glass'){if(a==='m2b')return'glass_busy';if(!d.m1)return'glass_cold';if(!fl.betray)return'glass_cold';if(!d.m2)return'glass0';return'glass_done'}
  if(w==='sparrow'){if(a==='m3')return'sp_busy';if(!d.m2)return'sp_wait';if(!d.m3)return'sp0';return'sp_done'}};
 // ------------------------------------------------------------------ achievements, panel, radar
 const AC2=[['fixer','Contact','Meet a fixer.',()=>Object.keys(ST.met).length>0],['m1','Paper Crane','Finish the first delivery.',()=>!!ST.done.m1],['ending','Closing Credits','Reach a story ending.',()=>!!ST.ending]];
 const check=()=>{try{for(const a of AC2)if(a[3]()&&window.__plus&&window.__plus.S&&!window.__plus.S.ach[a[0]]){window.__plus.S.ach[a[0]]=1;msg('🏆 ACHIEVEMENT  '+a[1]+' — '+a[2],'#ffd24a');if(window.__plus.lab)window.__plus.lab()}}catch(e){}};
 try{if(window.__plus&&window.__plus.AC){for(const a of AC2)window.__plus.AC.push(a);if(window.__plus.lab)window.__plus.lab()}}catch(e){}
 const btn=document.createElement('button'),pan=document.createElement('div');
 btn.textContent='STORY';btn.style.cssText='position:fixed;left:190px;top:96px;z-index:30;font:700 11px/1 system-ui,sans-serif;letter-spacing:.1em;color:#fcee0a;background:rgba(20,14,36,.78);border:1px solid #fcee0a;border-radius:999px;padding:6px 12px;cursor:pointer;display:none';
 pan.style.cssText='position:fixed;left:14px;top:126px;z-index:32;width:min(340px,calc(100vw - 28px));max-height:60vh;overflow:auto;background:rgba(10,6,22,.95);border:1px solid #fcee0a;border-radius:12px;padding:12px 14px;color:#efe9ff;font:13px/1.45 system-ui,sans-serif;display:none';
 const drawPan=()=>{const d=ST.done,row=(ok,t)=>'<div style="padding:5px 0;border-top:1px solid #2b1c52;opacity:'+(ok?1:.55)+'">'+(ok?'★ ':'☆ ')+t+'</div>';
  pan.innerHTML='<div style="font:700 12px system-ui;letter-spacing:.14em;color:#fcee0a;margin-bottom:6px">STORY · PAPER CRANES</div>'+
   row(d.m1,'Job 1 · Paper Crane (Mika)'+(d.m1?(ST.flags.betray?' — sold to Glass':' — delivered clean to Doc'):''))+row(d.m2,'Job 2 · '+(ST.flags.betray?'The Hit (Glass)':'The Tail (Doc Hollow)')+(ST.flags.m2?' — '+ST.flags.m2:''))+row(d.m3,'Job 3 · Blackout (Sparrow)')+
   (ST.ending?'<div style="margin-top:8px;color:#fcee0a">ENDING: '+ST.ending.toUpperCase()+'</div><div style="color:#a79bd0">'+EPI[ST.ending]+'</div>':'<div style="margin-top:8px;color:#a79bd0;font-size:12px">Find the fixers: MIKA is on the pavement near the start; follow the radar blips.</div>')+
   '<div style="margin-top:10px"><button id="spRst" style="background:none;border:1px solid #2b1c52;color:#a79bd0;border-radius:8px;padding:4px 10px;font:12px system-ui;cursor:pointer">Restart story</button></div>';
  const r=pan.querySelector('#spRst');if(r)r.onclick=()=>{ST.flags={};ST.done={};ST.ending=null;ST.met={};save();endAct();drawPan()}};
 btn.onclick=()=>{const o=pan.style.display==='none';pan.style.display=o?'block':'none';if(o)drawPan()};document.body.appendChild(btn);document.body.appendChild(pan);
 try{if(typeof EV!=='undefined'&&EV.blips){const b0=EV.blips;EV.blips=function(blip){b0.apply(this,arguments);try{
  for(const [k,f] of Object.entries(FX))blip(f.p.x,f.p.z,f.css,5,'d',1);
  if(act&&act.goal&&act.cur&&act.cur.k==='goto')blip(act.goal.x,act.goal.z,'#fcee0a',6,'d',1);if(act&&act.cur&&act.cur.k==='cps')blip(CPS[act.cp].x,CPS[act.cp].z,'#fcee0a',6,'d',1);
  if(target&&target.x<9e4)blip(target.x,target.z,'#ff3b3b',5,'d',0)}catch(e){}}}}catch(e){}
 try{const b0=bust;bust=function(){try{if(act)failJob('you were busted')}catch(e){}return b0.apply(this,arguments)}}catch(e){}
 try{const r0=reset;reset=function(){try{if(act)failJob('reset')}catch(e){}return r0.apply(this,arguments)}}catch(e){}
 // ------------------------------------------------------------------ per frame
 let tT=0;
 dzTick.push((dt,t)=>{try{
  const on=ok();btn.style.display=on?'block':'none';if(!on){if(cur&&!(act&&act.cur&&act.cur.k==='choice'))closeDlg();if(pan.style.display!=='none')pan.style.display='none';return}
  dt=Math.min(dt,.1);coolT-=dt;
  for(const [k,g] of Object.entries(figs)){if(g.userData.r)g.userData.r.rotation.y=t;}
  tickAct(dt);
  if(act&&act.cur&&act.cur.k==='choice'&&!cur)openNode(act.cur.node,1);
  // talk range
  let near=null,nd=1e9;for(const [k,f] of Object.entries(FX)){const d=Math.hypot(pl.x-f.p.x,pl.z-f.p.z);if(d<nd){nd=d;near=k}}
  if(cur){const w=N[cur].who;if(Math.hypot(pl.x-FX[w].p.x,pl.z-FX[w].p.z)>40&&!(act&&act.cur&&act.cur.k==='choice'))closeDlg()}
  if(nd>22)away=true;
  if(!cur&&away&&coolT<=0&&nd<5.5&&(Math.abs(pl.v)<6||onFoot)&&!(act&&act.cur&&act.cur.k==='choice')){away=false;coolT=2;ST.met[near]=1;save();openNode(entry(near),0);check()}
 }catch(e){if(!window.__spErr){window.__spErr=1;console.warn('[story+] tick error',e)}}});
 window.__story={ST,N,FX,get act(){return act},get target(){return target},get cur(){return cur},pick,startJob,openNode,entry,CPS,PICKUP,tick:dt=>{try{tickAct(dt)}catch(e){}}};
 console.log('[story+] fixers and branching story ready');
}catch(e){console.warn('[story+] disabled:',e)}})();
