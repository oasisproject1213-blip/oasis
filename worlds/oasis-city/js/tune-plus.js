/* NEON DRIVE classic · TUNE+ (0.5.10-dev) · plain script after mirror-plus.js; js/game.js is unchanged. Original work.
   A small tuning panel (Alt+T, or "Tuning..." under the settings gear): power, top speed, grip, steering sharpness, stability assist and drive layout (FWD / RWD / AWD).
   POWER also scales how much of that power the tyres can put down (most cars here are grip-limited off the line, so thrust alone would do almost nothing). The numbers are multipliers on the DRIVE+ vehicle model (js/drive-plus.js calls window.__tune.apply(P) once per frame), so they only change the REALISTIC and SIM driving
   styles for cars and trucks: the ORIGINAL arcade handling, bikes, boats, aircraft and trains are not touched. A setting can apply to every car or just the one you are driving.
   Single-player only: while you are online in a multiplayer lobby the panel is locked and the multipliers are ignored, so nobody gets a speed edge over other players.
   Saved in the browser (nd_tune). No cash, XP or achievements involved; changing nothing keeps the game exactly as it was. */
(()=>{try{
 const miss=[];for(const [n,f] of Object.entries({run:()=>run,ci:()=>ci,CARS:()=>CARS,msg:()=>msg}))try{if(f()===undefined)miss.push(n)}catch(e){miss.push(n)}
 if(miss.length||!window.__drv){console.warn('[tune+] skipped, missing:',miss.join(',')||'__drv');return}
 const doc=document,DEF={pw:1,top:1,grip:1,steer:1,assist:1,drive:'stock'};
 const SL=[['pw','POWER',.6,1.8,.05,'engine thrust'],['top','TOP SPEED',.7,1.4,.05,'where the engine runs out of pull'],['grip','GRIP',.7,1.3,.05,'tyre grip: more = stickier, less = slides sooner'],['steer','STEERING',.6,1.5,.05,'how much lock the car can use at speed'],['assist','STABILITY ASSIST',0,1.5,.05,'0 = none, 1 = stock; catches slides for you']];
 let store={g:Object.assign({},DEF),c:{}};try{const j=JSON.parse(localStorage.getItem('nd_tune')||'null');if(j&&j.g){store.g=Object.assign({},DEF,j.g);store.c=j.c||{}}}catch(e){}
 const save=()=>{try{localStorage.setItem('nd_tune',JSON.stringify(store))}catch(e){}};
 const clean=o=>{const r=Object.assign({},DEF);for(const [k,,lo,hi] of SL)if(typeof o[k]==='number'&&isFinite(o[k]))r[k]=Math.min(hi,Math.max(lo,o[k]));if(['stock','f','r','a'].includes(o.drive))r.drive=o.drive;return r};
 const locked=()=>{try{const m=window.__mp;return !!(m&&m.session&&m.session.status==='online')}catch(e){return false}};
 const cur=()=>{const c=store.c[ci];return clean(c||store.g)};
 const isDef=o=>SL.every(([k])=>Math.abs(o[k]-1)<1e-9)&&o.drive==='stock';
 const T=window.__tune={store,DEF,cur,locked,save,
  active:()=>!locked()&&!isDef(cur()),
  apply:P=>{const o=cur();P.a0*=o.pw;P.trk=Math.pow(o.pw,.8);P.top*=o.top;P.mu*=o.grip;P.steerK=(P.steerK||1.12)*o.steer;P.assist=Math.min(1.5,Math.max(0,(P.assist==null?1:P.assist)*o.assist));if(o.drive!=='stock')P.drive=o.drive},
  err:0};
 // ---- panel
 const css=doc.createElement('style');css.textContent='#tn{position:fixed;right:14px;top:112px;width:290px;z-index:30;background:rgba(10,6,24,.94);border:1px solid #2ff3ff;border-radius:14px;padding:12px 14px 12px;color:#efe9ff;font:12px/1.4 system-ui,sans-serif;box-shadow:0 0 28px #2ff3ff33;display:none}#tn.on{display:block}#tn h3{margin:0 0 2px;font:700 12px system-ui,sans-serif;letter-spacing:.16em;color:#2ff3ff}#tn .sub{color:#a79bd0;margin-bottom:8px}#tn label{display:block;margin:7px 0 0;font-weight:600;letter-spacing:.06em;font-size:11px;color:#cfc6f5}#tn label span{float:right;font-variant-numeric:tabular-nums;color:#fff}#tn input[type=range]{width:100%}#tn select,#tn button{background:#140d28;color:#efe9ff;border:1px solid #2b1c52;border-radius:8px;padding:5px 9px;font:600 11px system-ui,sans-serif;cursor:pointer}#tn .row{display:flex;gap:8px;align-items:center;margin-top:9px;flex-wrap:wrap}#tn .lock{color:#ffcc66;margin:6px 0 0;display:none}#tn.lk .lock{display:block}#tn.lk input,#tn.lk select{opacity:.5;pointer-events:none}';doc.head.appendChild(css);
 const P=doc.createElement('div');P.id='tn';P.setAttribute('role','dialog');P.setAttribute('aria-label','Tuning');
 P.innerHTML='<h3>TUNING</h3><div class="sub" id="tn-car"></div>'+SL.map(([k,n,lo,hi,st,tip])=>'<label title="'+tip+'">'+n+'<span id="tv-'+k+'"></span><input type="range" id="ts-'+k+'" min="'+lo+'" max="'+hi+'" step="'+st+'"></label>').join('')+
  '<label>DRIVE LAYOUT<select id="ts-drive" style="float:right"><option value="stock">STOCK</option><option value="f">FWD</option><option value="r">RWD</option><option value="a">AWD</option></select></label><div style="clear:both"></div>'+
  '<div class="row"><label style="margin:0;display:flex;gap:6px;align-items:center"><input type="checkbox" id="tn-one"> only this car</label></div>'+
  '<div class="row"><button id="tn-rs">RESET</button><button id="tn-x">CLOSE</button></div><div class="sub" style="margin-top:8px;font-size:10.5px">Works with REALISTIC and SIM driving (Alt+D). Bikes, boats and aircraft are not tuned. Alt+T opens or closes this panel.</div><div class="lock" id="tn-lk">Locked while you are online in a multiplayer lobby.</div>';
 doc.body.appendChild(P);
 const $=id=>doc.getElementById(id);
 const edit=()=>$('tn-one').checked?(store.c[ci]=store.c[ci]||clean(store.g)):store.g;
 const sync=()=>{const o=cur();$('tn-one').checked=!!store.c[ci];for(const [k] of SL){$('ts-'+k).value=o[k];$('tv-'+k).textContent=Math.round(o[k]*100)+'%'}$('ts-drive').value=o.drive;try{$('tn-car').textContent=(CARS[ci]&&CARS[ci][0]||'').toUpperCase()+(store.c[ci]?'  ·  car-only setting':'  ·  all cars')}catch(e){}P.classList.toggle('lk',locked())};
 const set=(k,v)=>{const o=edit();o[k]=v;Object.assign(o,clean(o));save();sync()};
 for(const [k] of SL)$('ts-'+k).oninput=e=>set(k,+e.target.value);
 $('ts-drive').onchange=e=>set('drive',e.target.value);
 $('tn-one').onchange=e=>{if(e.target.checked){store.c[ci]=clean(store.g)}else delete store.c[ci];save();sync()};
 $('tn-rs').onclick=()=>{if($('tn-one').checked)store.c[ci]=Object.assign({},DEF);else store.g=Object.assign({},DEF);T.store.g=store.g;save();sync()};
 $('tn-x').onclick=()=>open(false);
 const open=on=>{if(on===undefined)on=!P.classList.contains('on');P.classList.toggle('on',on);if(on)sync()};
 T.open=open;
 addEventListener('keydown',e=>{const t=e.target&&e.target.tagName;if(t==='INPUT'||t==='TEXTAREA'||t==='SELECT')return;
  if(e.altKey&&(e.key==='t'||e.key==='T')&&run){e.preventDefault();e.stopImmediatePropagation();open();return}
  if(e.key==='Escape'&&P.classList.contains('on')){open(false)}},true);
 // entry under the settings gear
 try{const set0=$('set');if(set0){const b=doc.createElement('button');b.textContent='TUNING… (Alt+T)';b.onclick=()=>open(true);set0.appendChild(b)}}catch(e){}
 // keep the panel's car name and lock state fresh while it is open
 let acc=0,last=ci;if(typeof dzTick!=='undefined')dzTick.push(dt=>{try{acc+=dt;if(acc<.5)return;acc=0;if(P.classList.contains('on')&&(last!==ci||P.classList.contains('lk')!==locked())){last=ci;sync()}}catch(e){T.err++}});
 console.log('[tune+] tuning panel ready (Alt+T)');
}catch(e){console.warn('[tune+] disabled:',e)}})();
