/* NEON DRIVE classic · PAD+ (p74) · gamepad support and a first-run tutorial. Plain script after perf-plus.js; js/game.js is unchanged.
   The pad is translated into the same keyboard events the game already listens for, so every feature works with it (driving, on foot, helicopter,
   menus that use keys). Steering is digital (left/right past a dead zone), because the game's steering reads keys, not an analog value.
     Left stick  steer / walk          RT  throttle (on foot: shoot)      LT  brake / reverse (on foot: rob)
     A  handbrake / shoot              X   nitro                          Y   get in / out
     B  horn                           RB  change view                    LB  next radio station
     D-pad up  change car              D-pad down  switch weapon          D-pad right  photo mode
     L-stick click  cinema camera      R-stick click  screenshot          Start  pause (Esc)          Back  car market
   Tutorial: a short checklist card the first time you play (skippable; replay it from the console with __tut.reset()). */
(()=>{try{
 // ---------------------------------------------------------------- gamepad
 const down={};
 const fire=(key,on)=>{if(!!down[key]===on)return;down[key]=on;try{window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{key,bubbles:true,cancelable:true}))}catch(e){}};
 const releaseAll=()=>{for(const k of Object.keys(down))if(down[k])fire(k,false)};
 let padSeen=0;
 const poll=()=>{try{
  const pads=(navigator.getGamepads&&navigator.getGamepads())||[];let gp=null;for(const p of pads)if(p&&p.connected){gp=p;break}
  if(!gp){if(padSeen){padSeen=0;releaseAll()}requestAnimationFrame(poll);return}
  if(!padSeen){padSeen=1;try{msg('GAMEPAD CONNECTED','#9dffb0')}catch(e){}}
  const b=i=>{const x=gp.buttons[i];return !!x&&(x.pressed||x.value>.3)},ax=i=>gp.axes[i]||0;
  const foot=typeof onFoot!=='undefined'&&onFoot,live=typeof run!=='undefined'&&run;
  const dz=.35,lx=ax(0),ly=ax(1);
  fire('a',lx<-dz);fire('d',lx>dz);
  const up=ly<-dz,dn=ly>dz,rt=b(7),lt=b(6);
  fire('w',up||(!foot&&rt));fire('s',dn||(!foot&&lt));
  fire(' ',b(0)||(foot&&rt));fire('shift',!foot&&b(2));fire('z',foot&&b(2));fire('f',b(3));fire('h',b(1));fire('g',foot&&lt);
  fire('v',b(5));fire('n',b(4));fire('c',b(12));fire('q',b(13));fire('p',b(15));fire('b',b(10));fire('j',b(11));fire('m',b(8));
  fire('escape',b(9));
 }catch(e){}requestAnimationFrame(poll)};
 requestAnimationFrame(poll);
 addEventListener('blur',releaseAll);
 // ---------------------------------------------------------------- tutorial
 const KEY='nd_tut';let done=0;try{done=+localStorage.getItem(KEY)||0}catch(e){}
 const mv0={x:0,z:0,d:0},seen={sp:0,v:0,foot:0,ph:0};
 const P=()=>({x:pl.x,z:pl.z});
 const steps=[
  ['Drive','Hold <kbd>W</kbd> to accelerate, <kbd>S</kbd> to brake, <kbd>A</kbd>/<kbd>D</kbd> to steer. Gamepad: RT / LT / left stick.',()=>mv0.d>60],
  ['Handbrake & nitro','Tap <kbd>Space</kbd> to handbrake round a corner, <kbd>Shift</kbd> for nitro. Gamepad: A / X.',()=>seen.sp],
  ['Change the view','Press <kbd>V</kbd> to cycle chase, first person and map. Gamepad: RB.',()=>seen.v],
  ['Get out of the car','Press <kbd>F</kbd> to step out (and again beside any car to get in). Gamepad: Y.',()=>seen.foot],
  ['Photo mode','Press <kbd>P</kbd> for photo mode with depth of field, <kbd>B</kbd> for the cinema camera. Gamepad: D-pad right / left-stick click.',()=>seen.ph],
  ['You are set','Open <b>ACHIEVEMENTS</b> (top left) for goals. Drive east past the airfield to find the army base. <kbd>Esc</kbd> opens settings.',()=>false]];
 let si=0,card=null,lastP=null,hold=0;
 const track=e=>{if(!card)return;const k=e.key.toLowerCase();if(k===' '||k==='shift')seen.sp=1;if(k==='v')seen.v=1;if(k==='p'||k==='b')seen.ph=1};
 addEventListener('keydown',track,true);
 const mk=()=>{card=document.createElement('div');card.style.cssText='position:fixed;left:50%;top:150px;transform:translateX(-50%);z-index:35;width:min(430px,calc(100vw - 28px));background:rgba(10,6,22,.92);border:1px solid #2ff3ff;border-radius:12px;padding:12px 14px 10px;color:#efe9ff;font:13px/1.45 system-ui,sans-serif;box-shadow:0 0 24px #2ff3ff33';
  card.innerHTML='<div id="tt" style="font:700 11px system-ui;letter-spacing:.14em;color:#2ff3ff"></div><div id="tb" style="margin:5px 0 8px"></div><div style="display:flex;justify-content:space-between;align-items:center"><span id="tp" style="color:#a79bd0;font-size:11px"></span><button id="ts" style="background:none;border:1px solid #2b1c52;color:#a79bd0;border-radius:8px;padding:3px 10px;font:12px system-ui;cursor:pointer">Skip tutorial</button></div>';
  card.querySelectorAll('kbd').forEach(k=>0);document.body.appendChild(card);card.querySelector('#ts').onclick=()=>finish()};
 const style=document.createElement('style');style.textContent='#tb kbd{font:600 11px ui-monospace,monospace;border:1px solid #2b1c52;border-bottom-width:2px;border-radius:5px;padding:0 5px;background:#1b1138}';document.head.appendChild(style);
 const render=()=>{if(!card)return;const s=steps[si];card.querySelector('#tt').textContent='TUTORIAL · '+(si+1)+'/'+steps.length+' · '+s[0].toUpperCase();card.querySelector('#tb').innerHTML=s[1];card.querySelector('#tp').textContent=si<steps.length-1?'completes automatically':'';card.querySelector('#ts').textContent=si<steps.length-1?'Skip tutorial':'Close'};
 const finish=()=>{done=1;try{localStorage.setItem(KEY,'1')}catch(e){}if(card){card.remove();card=null}};
 const tick=dt=>{try{
  if(done)return;const live=typeof run!=='undefined'&&run&&!(typeof inShop!=='undefined'&&inShop);if(!live){if(card)card.style.display='none';return}
  if(!card){mk();render()}card.style.display='block';
  if(lastP){mv0.d+=Math.hypot(pl.x-lastP.x,pl.z-lastP.z)<40?Math.hypot(pl.x-lastP.x,pl.z-lastP.z):0}lastP=P();
  if(typeof onFoot!=='undefined'&&onFoot)seen.foot=1;
  if(si<steps.length-1&&steps[si][2]()){hold+=dt;if(hold>.8){si++;hold=0;render()}}else hold=0;
  if(si===steps.length-1){hold+=dt;if(hold>14)finish()}}catch(e){}};
 if(typeof dzTick!=='undefined')dzTick.push((dt)=>tick(dt));
 window.__tut={reset(){done=0;si=0;seen.sp=seen.v=seen.foot=seen.ph=0;mv0.d=0;try{localStorage.removeItem(KEY)}catch(e){}}};
 console.log('[pad+] gamepad + tutorial ready');
}catch(e){console.warn('[pad+] disabled:',e)}})();
