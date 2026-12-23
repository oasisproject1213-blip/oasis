/* NEON DRIVE classic · MULTIPLAYER+ (p78) · plain script after street-plus.js; js/game.js is unchanged. Original code only.
   Needs os/net/oasis-net.js (global OASIS.Net, loaded by play.html before this file). Does NOTHING until you press JOIN, so solo play is untouched.
   It reuses the OASIS network layer (Session, interpolation, server-authoritative Hub: speed caps, rate limits, chat sanitising) and adds:
     - other players drive their REAL car model (the car index travels in the state tuple's vehicle id), with name tag, brake light and chat bubble
     - lobby / private room code / "This browser" (tabs, no server) / WebSocket server mode; chat, /me emotes, mute, player list with distance
     - player blips on the radar, optional light collisions with other players' cars (both sides feel the hit locally)
     - slash commands, carried as hidden chat lines starting with "§" (other clients decode them, nobody sees the raw text):
         /ping            share your position: a marker + radar blip appears for everyone for 30 s
         /race            challenge the lobby to a race to a junction ~700 m ahead (20 s to accept, 3-2-1, first to arrive wins; XP only)
         /tp <name>       jump next to a player (sent as a flagged teleport, the server allows it once per 4 s)
         /help
   Shared: position, heading, speed, vehicle id, brake/lights/horn/nitro/dead flags, damage. NOT shared: traffic, police, weather, missions, cash, story.
   World id for the lobby is 'neon-drive' (separate from the 'neon-city' open-world page). Mode "Server" needs server/oasis-server.mjs (docs/MULTIPLAYER.md);
   an https page cannot reach a plain ws:// server, so on the hosted artifact use "This browser" (two tabs).
   Everything is wrapped in try/catch; if a game internal is missing the script logs a warning and the game runs unchanged. */
(()=>{try{
 const Net=window.OASIS&&window.OASIS.Net;
 if(!Net){console.warn('[mp+] skipped: os/net/oasis-net.js not loaded');return}
 const miss=[];for(const [n,f] of Object.entries({dzTick:()=>dzTick,pl:()=>pl,sc:()=>sc,msg:()=>msg,CARS:()=>CARS,mkc:()=>mkc,ALL:()=>ALL,carHit:()=>carHit,P:()=>P,E:()=>E,cam:()=>cam}))try{if(f()===undefined)miss.push(n)}catch(e){miss.push(n)}
 if(miss.length){console.warn('[mp+] skipped, missing:',miss.join(','));return}
 const T3=THREE,FLAG=Net.protocol.FLAG,doc=document,rnd=Math.random;
 const WORLD='neon-drive',DEF_URL='ws://localhost:2567/oasis';
 const cfg=(()=>{const d={name:'',mode:'tabs',url:DEF_URL,radar:1,coll:1,muted:[]};try{Object.assign(d,JSON.parse(localStorage.getItem('nd_mp')||'{}'))}catch(e){}if(!Array.isArray(d.muted))d.muted=[];return d})();
 const saveC=()=>{try{localStorage.setItem('nd_mp',JSON.stringify(cfg))}catch(e){}};
 const ok=()=>typeof run!=='undefined'&&run;
 const mp=window.__mp={session:null,avatars:{},status:'idle',count:0,races:{},pings:[]};
 let session=null,sendTimer=0,lastSent=null,lastT=0,speedEst=0,raf=0;
 const ui={};
 // ------------------------------------------------------------------ local pose -> network tuple
 const kindNow=()=>{if(typeof inShop!=='undefined'&&inShop)return 7;if(typeof onFoot!=='undefined'&&onFoot)return 1;
  try{if(typeof FLY!=='undefined'&&FLY)return 2;if(typeof BT!=='undefined'&&BT)return 3;if(typeof PLN!=='undefined'&&PLN)return 4;if(typeof PCH!=='undefined'&&PCH)return 5}catch(e){}return 0};
 const altNow=k=>{try{const o=k===2?FLY:k===4?PLN:k===5?PCH:null;if(o){const y=o.y??o.alt??o.h_;if(Number.isFinite(y))return Math.max(0,Math.min(3000,y))}}catch(e){}return 0};
 const toTuple=()=>{
  if(!ok()||!Number.isFinite(pl.x)||!Number.isFinite(pl.z))return null;
  const now=performance.now(),dt=lastSent?Math.max(.016,(now-lastT)/1000):.05,d=lastSent?Math.hypot(pl.x-lastSent.x,pl.z-lastSent.z):0;
  const warp=lastSent&&d/dt>420&&d>60;speedEst=lastSent?speedEst*.6+.4*Math.min(300,d/dt):0;lastSent={x:pl.x,z:pl.z};lastT=now;
  const k=kindNow();let h=Number.isFinite(pl.h)?pl.h:0;h=((h+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
  mp.me={x:pl.x,z:pl.z,h,k};
  if(k===7)return[pl.x,pl.z,h,0,0,7,0,0,0,0];
  let fl=warp?FLAG.WARP:0;
  if(k===0){if(K.s||K.arrowdown||K[' '])fl|=FLAG.BRAKE;fl|=FLAG.LIGHTS;if(pl.bst||pl.nbA)fl|=FLAG.NITRO;if(K.h)fl|=FLAG.HORN;if(pl.dead)fl|=FLAG.DEAD}
  const ci_=typeof ci!=='undefined'&&CARS[ci]?ci:0;
  const dmg=typeof cdm!=='undefined'?Math.max(0,Math.min(100,100-cdm)):0;
  return[pl.x,pl.z,h,k===1?Math.min(speedEst,13):Math.min(speedEst,140),altNow(k),k,k===0?ci_:0,Math.max(-1,Math.min(1,pl.st||0)),fl,dmg]};
 const sendLoop=()=>{if(!session||session.status!=='online')return;const t=toTuple();if(t)session.sendState(t)};
 // ------------------------------------------------------------------ remote avatars
 const hue=id=>{let n=0;for(let i=0;i<id.length;i++)n=(n*31+id.charCodeAt(i))>>>0;return n%360};
 const tagTex=(name,col)=>{const c=doc.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d');g.fillStyle='rgba(5,3,15,.7)';g.fillRect(0,8,256,48);g.strokeStyle=col;g.lineWidth=3;g.strokeRect(2,10,252,44);g.font='bold 28px monospace';g.textAlign='center';g.textBaseline='middle';g.fillStyle=col;g.fillText(name,128,33);const t=new T3.CanvasTexture(c);t.minFilter=T3.LinearFilter;return t};
 const bubbleTex=(text,col)=>{const c=doc.createElement('canvas');c.width=512;c.height=160;const g=c.getContext('2d');g.font='bold 30px sans-serif';g.textAlign='center';g.textBaseline='top';
  const words=String(text).split(/\s+/),lines=[];let cur='';words.forEach(w=>{const t=cur?cur+' '+w:w;if(g.measureText(t).width>440&&cur){lines.push(cur);cur=w}else cur=t});if(cur)lines.push(cur);if(lines.length>3){lines.length=3;lines[2]=lines[2].slice(0,-1)+'…'}
  const h=lines.length*38+24,y0=150-h;g.fillStyle='rgba(8,5,22,.82)';g.fillRect(8,y0,496,h);g.strokeStyle=col;g.lineWidth=3;g.strokeRect(9,y0+1,494,h-2);g.fillStyle='#fff';lines.forEach((l,i)=>g.fillText(l,256,y0+12+i*38,470));const t=new T3.CanvasTexture(c);t.minFilter=T3.LinearFilter;return t};
 const brakeG=new T3.PlaneGeometry(1.6,.28),brakeM=()=>new T3.MeshBasicMaterial({color:0xff2030,transparent:true,opacity:.95,blending:T3.AdditiveBlending,depthWrite:false,side:T3.DoubleSide});
 const genBody=(kind,col)=>{const g=new T3.Group(),m=new T3.MeshBasicMaterial({color:col}),dark=new T3.MeshBasicMaterial({color:0x07060f}),add=(geo,mat,x,y,z)=>{const o=new T3.Mesh(geo,mat);o.position.set(x,y,z);g.add(o);return o};let top=2.4;
  if(kind===1){add(new T3.CylinderGeometry(.28,.32,1.1,10),m,0,.75,0);add(new T3.SphereGeometry(.26,10,8),m,0,1.55,0);top=2.3}
  else if(kind===3){const c=add(new T3.CylinderGeometry(.8,.8,4.2,12),dark,0,.8,0);c.rotation.x=Math.PI/2;add(new T3.SphereGeometry(.85,12,8),m,0,.8,-2.1);top=3.4}
  else if(kind===0){add(new T3.BoxGeometry(1.8,.7,4),dark,0,.7,0);add(new T3.BoxGeometry(1.5,.5,2),m,0,1.2,.2);top=3.2}
  else{const c=add(new T3.ConeGeometry(.8,4,8),dark,0,.8,0);c.rotation.x=-Math.PI/2;add(new T3.BoxGeometry(5.2,.12,1.4),m,0,.8,.6);top=3.4}
  g.userData.top=top;return g};
 const carBody=ci_=>{const c=CARS[ci_];if(!c)return null;try{const m=mkc(c);m.visible=true;const L=c[3]||4.2;m.userData.top=3.2;m.userData.L=L;
   const br=new T3.Mesh(brakeG,brakeM());br.position.set(0,.85,L*.5+.05);br.visible=false;br.userData.brake=1;m.add(br);m.userData.brk=br;return m}catch(e){return null}};
 const makeAvatar=(id,name)=>{const col=new T3.Color().setHSL(hue(id)/360,1,.6),holder=new T3.Group();
  const tag=new T3.Sprite(new T3.SpriteMaterial({map:tagTex(name,'#'+col.getHexString()),transparent:true,depthWrite:false,depthTest:false,fog:false}));tag.renderOrder=999;holder.add(tag);
  const proxy={x:1e5,z:1e5,h:0,v:0,remote:1,by:1,m:holder,c:CARS[0],dm:100,on:1,d:0,last:''};
  sc.add(holder);ALL.push(proxy);return{holder,tag,col,kind:-1,vid:-1,body:null,name,id,proxy,top:2.4}};
 const dropAvatar=a=>{try{sc.remove(a.holder)}catch(e){}const j=ALL.indexOf(a.proxy);if(j>=0)ALL.splice(j,1);
  a.holder.traverse(o=>{if(o.userData&&o.userData.brake)return;if(o.material&&o.material.map)o.material.map.dispose()})};
 const showBubble=(a,text)=>{endBubble(a);const sp=new T3.Sprite(new T3.SpriteMaterial({map:bubbleTex(text,'#'+a.col.getHexString()),transparent:true,depthWrite:false,depthTest:false,fog:false}));sp.renderOrder=1000;a.holder.add(sp);a.bubble=sp;a.bubbleUntil=performance.now()+6500};
 const endBubble=a=>{if(!a.bubble)return;a.holder.remove(a.bubble);if(a.bubble.material.map)a.bubble.material.map.dispose();a.bubble.material.dispose();a.bubble=null};
 const relVec=P_=>{const m=mp.me;if(!m)return null;const dx=P_.x-m.x,dz=P_.z-m.z,sn=Math.sin(m.h),cs=Math.cos(m.h);return{fwd:dx*sn-dz*cs,right:dx*cs+dz*sn,d:Math.hypot(dx,dz)}};
 let ccd=0;
 const updateAvatars=()=>{
  raf=requestAnimationFrame(updateAvatars);
  const av=mp.avatars;
  if(!session||session.status!=='online'){for(const k in av){dropAvatar(av[k]);delete av[k]}return}
  try{
   const poses=session.poses(),seen={},cp=cam.position,now=performance.now();
   for(const r of poses){const P_=r.pose;seen[r.id]=1;let a=av[r.id];if(!a)a=av[r.id]=makeAvatar(r.id,r.name);
    const vis=P_.kind!==7&&!(P_.flags&FLAG.DEAD&&false);a.holder.visible=vis;if(a.bubble&&now>a.bubbleUntil)endBubble(a);
    a.proxy.x=vis?P_.x:1e5;a.proxy.z=vis?P_.z:1e5;a.proxy.h=P_.h;a.proxy.v=P_.v;if(!vis)continue;
    const vid=P_.kind===0?P_.vid:-1;
    if(a.kind!==P_.kind||a.vid!==vid){if(a.body){a.holder.remove(a.body)}let b=null;if(P_.kind===0)b=carBody(P_.vid);if(!b)b=genBody(P_.kind,a.col);a.body=b;a.holder.add(b);a.kind=P_.kind;a.vid=vid;a.top=b.userData.top||2.4}
    a.holder.position.set(P_.x,P_.y||0,P_.z);a.holder.rotation.y=-P_.h;
    if(a.body&&a.body.userData.brk)a.body.userData.brk.visible=!!(P_.flags&FLAG.BRAKE);
    const d=Math.hypot(cp.x-P_.x,cp.y-(P_.y||0),cp.z-P_.z),s=Math.max(1,Math.min(9,d/22));
    a.tag.scale.set(3.6*s,.9*s,1);a.tag.visible=d<450;a.tag.position.y=a.top*(.8+s*.2)+.4;
    if(a.bubble){a.bubble.visible=d<120;a.bubble.scale.set(6.4*s,2*s,1);a.bubble.position.y=a.tag.position.y+.5*s+1*s}
    // light collision with the local player's car (each side applies its own hit)
    if(cfg.coll&&P_.kind===0&&kindNow()===0&&!pl.dead&&ccd<=0){const dx=pl.x-P_.x,dz=pl.z-P_.z,dd=Math.hypot(dx,dz);
     if(dd<3.7&&dd>.01){const rv=Math.abs(pl.v-P_.v)+(dd<2?2:0);if(rv>2){ccd=.5;pl.x+=dx/dd*(3.7-dd)*.5;pl.z+=dz/dd*(3.7-dd)*.5;try{carHit(Math.min(14,rv*.35),0,-2);pl.v*=.8;if(typeof sfx==='function')sfx('hit',.8,pl.x,pl.z)}catch(e){}}}}}
   for(const id in av)if(!seen[id]){dropAvatar(av[id]);delete av[id]}
  }catch(e){if(!window.__mpErr){window.__mpErr=1;console.warn('[mp+] avatar update failed',e)}}};
 // ------------------------------------------------------------------ radar blips
 try{if(typeof EV!=='undefined'&&EV.blips){const b0=EV.blips;EV.blips=function(blip){b0.apply(this,arguments);try{
  if(session&&session.status==='online')for(const r of session.poses()){if(r.pose.kind===7)continue;blip(r.pose.x,r.pose.z,'hsl('+hue(r.id)+',100%,62%)',5,'d',1)}
  const t=performance.now();for(const p of mp.pings)if(t<p.until)blip(p.x,p.z,'#ffffff',7,'d',1);
  const rc=mp.race;if(rc&&rc.goal&&rc.st!=='done')blip(rc.goal.x,rc.goal.z,'#fcee0a',7,'d',1)}catch(e){}}}}catch(e){}
 // ------------------------------------------------------------------ hidden commands (chat lines starting with §)
 const isCmd=x=>typeof x==='string'&&x.charCodeAt(0)===167;
 const sendCmd=s=>{if(session&&session.status==='online')session.chat('§'+s)};
 const markG=new T3.CylinderGeometry(1.1,1.1,60,14,1,true),ringG=new T3.RingGeometry(.88,1,48).rotateX(-Math.PI/2);
 const addM=(c,o)=>new T3.MeshBasicMaterial({color:c,transparent:true,opacity:o,blending:T3.AdditiveBlending,depthWrite:false});
 const mkBeam=c=>{const g=new T3.Group(),b=new T3.Mesh(markG,addM(c,.22));b.position.y=30;const r=new T3.Mesh(ringG,addM(c,.9));r.scale.setScalar(4.5);r.position.y=.2;g.add(b);g.add(r);g.userData.r=r;return g};
 const ping=(name,x,z)=>{const g=mkBeam(0xffffff);g.position.set(x,0,z);sc.add(g);mp.pings.push({x,z,until:performance.now()+30000,g});toast(name+' pinged a location');
  setTimeout(()=>{try{sc.remove(g)}catch(e){}const i=mp.pings.findIndex(p=>p.g===g);if(i>=0)mp.pings.splice(i,1)},30500)};
 // ---- race
 const goalBeam=mkBeam(0xfcee0a);goalBeam.visible=false;sc.add(goalBeam);
 const raceBanner=doc.createElement('div');raceBanner.style.cssText='position:fixed;left:50%;top:150px;transform:translateX(-50%);z-index:37;min-width:260px;max-width:min(440px,calc(100vw - 28px));padding:10px 14px;border-radius:12px;font:700 13px/1.45 system-ui,sans-serif;color:#efe9ff;background:rgba(10,6,22,.94);border:1px solid #fcee0a;display:none;text-align:center';doc.body.appendChild(raceBanner);
 const showBanner=(html,btns)=>{raceBanner.innerHTML=html;raceBanner.style.display='block';if(btns){const row=doc.createElement('div');row.style.cssText='margin-top:8px;display:flex;gap:8px;justify-content:center';btns.forEach(([t,f])=>{const b=doc.createElement('button');b.textContent=t;b.style.cssText='padding:5px 14px;border-radius:8px;border:1px solid #2b1c52;background:#1b1138;color:#efe9ff;font:700 12px system-ui;cursor:pointer';b.onclick=f;row.appendChild(b)});raceBanner.appendChild(row)}};
 const hideBanner=()=>{raceBanner.style.display='none'};
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const pickGoal=()=>{const fx=Math.sin(pl.h),fz=-Math.cos(pl.h);for(let k=0;k<6;k++){const dist=700-k*100;const gx=Math.round((pl.x+fx*dist)/P)*P,gz=Math.round((pl.z+fz*dist)/P)*P;if(Math.abs(gx)<E-100&&Math.abs(gz)<E-100&&Math.hypot(gx-pl.x,gz-pl.z)>250)return{x:gx,z:gz}}return null};
 const startRace=()=>{
  if(!session||session.status!=='online'){toast('Join a lobby first (Alt+M).');return}
  if(mp.race&&mp.race.st!=='done'){toast('A race is already running.');return}
  const g=pickGoal();if(!g){toast('No suitable finish junction ahead. Point the car along a long road.');return}
  const id=(rnd()*1e6|0).toString(36);mp.race={id,goal:g,st:'invite',host:1,racers:{[session.selfId]:session.selfName},t:20,order:[]};
  sendCmd('R '+id+' '+g.x+' '+g.z);toast('Race invite sent (20 s). Finish: '+Math.round(Math.hypot(g.x-pl.x,g.z-pl.z))+' m away.')};
 const onRaceInvite=(from,name,id,x,z)=>{
  if(mp.race&&mp.race.st!=='done')return;
  const rc=mp.race={id,goal:{x,z},st:'asked',host:0,hostId:from,hostName:name,racers:{},t:20,order:[]};
  const d=Math.round(Math.hypot(x-pl.x,z-pl.z));
  showBanner('🏁 <b>'+esc(name)+'</b> challenges the lobby to a race<br><span style="font-weight:500;color:#a79bd0">Finish junction '+d+' m away. Starts in ~20 s.</span>',[['Accept',()=>{if(mp.race!==rc||rc.st!=='asked')return;rc.st='joined';sendCmd('A '+id);showBanner('Joined. Waiting for the start…');setGoal(rc.goal)}],['Decline',()=>{if(mp.race===rc){mp.race=null;hideBanner()}}]])};
 const setGoal=g=>{if(!g){goalBeam.visible=false;return}goalBeam.visible=true;goalBeam.position.set(g.x,0,g.z)};
 const raceGo=rc=>{rc.st='count';rc.c=3.99;setGoal(rc.goal);try{msg('RACE · GET READY','#fcee0a')}catch(e){}};
 const finishRace=(why)=>{const rc=mp.race;if(!rc)return;rc.st='done';setGoal(null);setTimeout(()=>{if(mp.race===rc){mp.race=null;hideBanner()}},9000)};
 const onRaceFinish=(from,name,id)=>{const rc=mp.race;if(!rc||rc.id!==id||rc.order.includes(from))return;rc.order.push(from);const pos=rc.order.length;
  const ord=pos+(pos===1?'st':pos===2?'nd':pos===3?'rd':'th');toast('🏁 '+name+' finished '+ord);
  if(from===(session&&session.selfId)){showBanner('🏁 You finished <b>'+ord+'</b>');const x=pos===1?80:25;try{PRG.xp(x);msg('+'+x+' STREET CRED XP','#fcee0a')}catch(e){}finishRace()}};
 const tickRace=dt=>{const rc=mp.race;if(!rc||!session)return;
  if(rc.goal&&goalBeam.visible&&goalBeam.userData.r)goalBeam.children[1].rotation.y+=dt;
  if(rc.st==='invite'&&rc.host){rc.t-=dt;showBanner('🏁 Race invite open · '+Math.max(0,rc.t|0)+' s · '+Object.keys(rc.racers).length+' racer(s)');if(rc.t<=0){if(Object.keys(rc.racers).length<2){toast('Nobody accepted. Race cancelled.');mp.race=null;hideBanner();return}sendCmd('G '+rc.id);raceGo(rc)}}
  else if(rc.st==='asked'){rc.t-=dt;if(rc.t<-12){mp.race=null;hideBanner()}}
  else if(rc.st==='count'){rc.c-=dt;const n=Math.ceil(rc.c);showBanner(n>0?'<span style="font-size:34px">'+n+'</span>':'<span style="font-size:34px;color:#00ff9c">GO!</span>');if(rc.c<=-.8){rc.st='run';rc.run=0;hideBanner()}}
  else if(rc.st==='run'){rc.run+=dt;const d=Math.hypot(pl.x-rc.goal.x,pl.z-rc.goal.z);
   if(!rc.fin&&d<16){rc.fin=1;sendCmd('F '+rc.id)}
   if(rc.run>240&&!rc.fin){toast('Race timed out.');finishRace()}}};
 const onCmd=(from,name,x)=>{const a=x.slice(1).trim().split(/\s+/),c=a[0];
  if(c==='P'){const px=+a[1],pz=+a[2];if(Number.isFinite(px)&&Number.isFinite(pz)&&Math.abs(px)<2e4&&Math.abs(pz)<2e4)ping(name,px,pz)}
  else if(c==='R'){const gx=+a[2],gz=+a[3];if(from!==session.selfId&&a[1]&&Number.isFinite(gx)&&Number.isFinite(gz)&&Math.abs(gx)<2e4&&Math.abs(gz)<2e4)onRaceInvite(from,name,String(a[1]).slice(0,12),gx,gz)}
  else if(c==='A'){const rc=mp.race;if(rc&&rc.host&&rc.id===a[1]&&rc.st==='invite'){rc.racers[from]=name;toast(name+' joined the race')}}
  else if(c==='G'){const rc=mp.race;if(rc&&rc.id===a[1]&&(rc.st==='joined')){raceGo(rc)}else if(rc&&rc.id===a[1]&&rc.st==='asked'){mp.race=null;hideBanner()}}
  else if(c==='F'){onRaceFinish(from,name,a[1])}};
 // ------------------------------------------------------------------ toasts, chat, UI
 const toast=t=>{try{msg(String(t).slice(0,120),'#b36bff')}catch(e){}};
 const isMuted=n=>cfg.muted.includes(String(n));
 const toggleMute=n=>{const i=cfg.muted.indexOf(n);if(i>=0)cfg.muted.splice(i,1);else cfg.muted.push(n);cfg.muted=cfg.muted.slice(-50);saveC();drawPlayers()};
 const logLine=(cls,build)=>{if(!ui.log)return;const d=doc.createElement('div');d.style.cssText='padding:1px 0;'+(cls==='sys'?'color:#a79bd0;':cls==='mine'?'color:#9dffb0;':'');build(d);ui.log.appendChild(d);while(ui.log.childElementCount>80)ui.log.firstElementChild.remove();ui.log.scrollTop=ui.log.scrollHeight};
 const onChat=l=>{
  if(!l.system&&isCmd(l.x)){try{onCmd(l.id,l.name,l.x)}catch(e){console.warn('[mp+] cmd',e)}return}
  if(!l.system&&!l.mine&&isMuted(l.name))return;
  let t=l.x,emote=false;if(!l.system&&/^\/me\s+\S/i.test(t)){emote=true;t=t.replace(/^\/me\s+/i,'')}
  if(!l.system&&!l.mine){const a=mp.avatars[l.id];if(a)showBubble(a,emote?'* '+l.name+' '+t:t);toast((emote?'* ':'')+l.name+(emote?' ':': ')+t)}
  logLine(l.system?'sys':l.mine?'mine':'',d=>{if(l.system)d.textContent=t;else if(emote)d.textContent='* '+l.name+' '+t;else{const b=doc.createElement('b');b.textContent=l.name+': ';d.appendChild(b);d.appendChild(doc.createTextNode(t))}})};
 const mkSession=()=>{const s=new Net.Session({makeTransport:()=>cfg.mode==='server'?new Net.WsTransport(cfg.url):new Net.LocalTransport()});
  s.on('status',onStatus);s.on('players',drawPlayers);s.on('room',drawRoom);s.on('chat',onChat);return s};
 const start=o=>{
  const nm=(ui.name&&ui.name.value||'').trim()||'Driver';cfg.name=nm;if(cfg.mode==='server'){cfg.url=(ui.url.value||'').trim()||DEF_URL}saveC();
  if(session)session.leave();session=mp.session=mkSession();lastSent=null;
  if(ui.log)ui.log.textContent='';
  session.join({name:nm,world:WORLD,create:!!o.create,room:o.room||undefined});
  clearInterval(sendTimer);sendTimer=setInterval(sendLoop,50);if(!raf)raf=requestAnimationFrame(updateAvatars)};
 const stop=()=>{clearInterval(sendTimer);sendTimer=0;mp.me=null;if(mp.race){finishRace();mp.race=null;hideBanner()}if(session)session.leave()};
 addEventListener('pagehide',()=>{try{stop()}catch(e){}});
 const setStat=t=>{if(ui.stat)ui.stat.textContent=t};
 const onStatus=(s,detail)=>{mp.status=s;const txt={idle:'Not connected.',connecting:'Connecting…',online:'Connected.',reconnecting:'Connection lost. Reconnecting…',error:detail||'Connection failed.'}[s];setStat(txt+(s==='reconnecting'&&detail?' ('+detail+')':''));
  if(ui.joinBtns)ui.joinBtns.forEach(b=>b.disabled=s==='connecting');if(ui.leave)ui.leave.disabled=s==='idle';badge()};
 const badge=()=>{const n=session&&session.status==='online'?session.remotes.size+1:0;mp.count=n;if(ui.btn)ui.btn.textContent='MULTIPLAYER'+(n>1?' · '+n:'')};
 const drawPlayers=()=>{badge();if(!ui.list)return;ui.list.textContent='';if(!session||session.status!=='online')return;
  const me=doc.createElement('li');me.textContent=session.selfName+' (you)';me.style.color='#9dffb0';ui.list.appendChild(me);
  session.remotes.forEach(r=>{const li=doc.createElement('li');li.dataset.id=r.id;li.style.cssText='display:flex;gap:8px;align-items:center;'+(isMuted(r.name)?'opacity:.5;':'');
   const dot=doc.createElement('span');dot.style.cssText='width:9px;height:9px;border-radius:50%;background:hsl('+hue(r.id)+',100%,60%)';li.appendChild(dot);
   const nm=doc.createElement('span');nm.textContent=r.name;li.appendChild(nm);const d=doc.createElement('span');d.className='mpd';d.style.cssText='color:#a79bd0;flex:1';li.appendChild(d);
   const mb=doc.createElement('button');mb.type='button';mb.textContent=isMuted(r.name)?'Unmute':'Mute';mb.style.cssText='font:11px system-ui;background:none;border:1px solid #2b1c52;color:#a79bd0;border-radius:6px;padding:1px 7px;cursor:pointer';mb.onclick=()=>toggleMute(r.name);li.appendChild(mb);ui.list.appendChild(li)});drawNearby()};
 const COMPASS=['↑','↗','→','↘','↓','↙','←','↖'];
 const drawNearby=()=>{if(!ui.list||!session||session.status!=='online')return;const by={};session.poses().forEach(r=>by[r.id]=r);
  ui.list.querySelectorAll('li[data-id]').forEach(li=>{const r=by[li.dataset.id],sp=li.querySelector('.mpd');if(!sp)return;const v=r&&r.pose.kind!==7?relVec(r.pose):null;
   sp.textContent=v?' '+COMPASS[((Math.round(Math.atan2(v.right,v.fwd)/(Math.PI/4))%8)+8)%8]+' '+(v.d<1000?Math.round(v.d)+' m':(v.d/1000).toFixed(1)+' km'):''})};
 const drawRoom=()=>{if(!ui.room)return;ui.room.textContent='';const r=session&&session.room;if(!r)return;
  if(r.private&&r.code){const b=doc.createElement('b');b.textContent=r.code;ui.room.append('Private room code: ',b)}else ui.room.textContent='Public lobby'};
 const help='Commands: /ping share your position · /race challenge the lobby to a race · /tp <name> jump to a player · /me <action> emote · /help';
 const runChat=t=>{
  const m=/^\/(\w+)\s*(.*)$/.exec(t);
  if(m){const c=m[1].toLowerCase(),arg=m[2].trim();
   if(c==='me')return session.chat(t);
   if(c==='ping'){if(!mp.me)return;sendCmd('P '+Math.round(pl.x)+' '+Math.round(pl.z));return}
   if(c==='race')return startRace();
   if(c==='tp'){const q=arg.toLowerCase();if(!q){toast('Usage: /tp <name>');return}let hit=null;for(const r of session.poses())if(r.name.toLowerCase().startsWith(q)){hit=r;break}
    if(!hit||hit.pose.kind===7){toast('No player matching "'+arg+'" is in the open world.');return}
    pl.x=hit.pose.x-Math.sin(hit.pose.h)*8;pl.z=hit.pose.z+Math.cos(hit.pose.h)*8;pl.h=hit.pose.h;pl.v=0;toast('Teleported next to '+hit.name);return}
   if(c==='help'){logLine('sys',d=>d.textContent=help);return}
   logLine('sys',d=>d.textContent='Unknown command. '+help);return}
  session.chat(t)};
 // ---- panel
 const css=doc.createElement('style');css.textContent='.mpP{position:fixed;left:14px;top:126px;z-index:33;width:min(380px,calc(100vw - 28px));max-height:calc(100vh - 150px);overflow:auto;background:rgba(10,6,22,.95);border:1px solid #b36bff;border-radius:12px;padding:12px 14px;color:#efe9ff;font:13px/1.45 system-ui,sans-serif;display:none}.mpP label{display:block;margin:6px 0 2px;color:#a79bd0;font-size:11px;letter-spacing:.06em}.mpP input[type=text],.mpP select{width:100%;box-sizing:border-box;background:#1b1138;border:1px solid #2b1c52;color:#efe9ff;border-radius:8px;padding:6px 8px;font:13px system-ui}.mpP .r{display:flex;gap:6px;margin:6px 0}.mpP .r>*{flex:1}.mpP button.b{background:#1b1138;border:1px solid #b36bff;color:#efe9ff;border-radius:8px;padding:6px 8px;font:700 12px system-ui;cursor:pointer}.mpP button.b:disabled{opacity:.5}.mpP ul{list-style:none;margin:6px 0;padding:0}.mpP .lg{height:110px;overflow:auto;background:#0d0820;border:1px solid #2b1c52;border-radius:8px;padding:6px 8px;font-size:12px}';doc.head.appendChild(css);
 const btn=doc.createElement('button'),pan=doc.createElement('div');pan.className='mpP';
 btn.textContent='MULTIPLAYER';btn.style.cssText='position:fixed;left:262px;top:96px;z-index:30;font:700 11px/1 system-ui,sans-serif;letter-spacing:.1em;color:#b36bff;background:rgba(20,14,36,.78);border:1px solid #b36bff;border-radius:999px;padding:6px 12px;cursor:pointer;display:none';ui.btn=btn;
 pan.innerHTML='<div style="font:700 12px system-ui;letter-spacing:.14em;color:#b36bff;margin-bottom:4px">MULTIPLAYER · NEON DRIVE</div>'+
  '<label>CALLSIGN</label><input type="text" data-name maxlength="14" spellcheck="false">'+
  '<label>CONNECT THROUGH</label><select data-mode><option value="tabs">This browser (other tabs or windows, no server)</option><option value="server">Server (WebSocket)</option></select>'+
  '<div data-urlrow><label>SERVER ADDRESS</label><input type="text" data-url spellcheck="false"></div>'+
  '<div class="r"><button class="b" data-a="join">Join lobby</button><button class="b" data-a="create">Private room</button></div>'+
  '<div class="r"><input type="text" data-code maxlength="8" placeholder="Room code" spellcheck="false"><button class="b" data-a="code">Join code</button></div>'+
  '<div class="r"><button class="b" data-a="leave">Leave</button><span data-stat style="flex:2;color:#a79bd0;align-self:center;font-size:12px">Not connected.</span></div>'+
  '<div style="color:#a79bd0" data-room></div><ul data-list></ul><div class="lg" data-log></div>'+
  '<input type="text" data-chat maxlength="140" placeholder="Message, or /help  (Enter to send)" spellcheck="false" style="margin-top:6px;width:100%;box-sizing:border-box;background:#1b1138;border:1px solid #2b1c52;color:#efe9ff;border-radius:8px;padding:6px 8px;font:13px system-ui">'+
  '<label style="display:flex;gap:6px;align-items:center;margin-top:8px"><input type="checkbox" data-radar> Show players on the radar</label><label style="display:flex;gap:6px;align-items:center;margin-top:2px"><input type="checkbox" data-coll> Bump into other players\' cars</label>'+
  '<div style="margin-top:6px;color:#a79bd0;font-size:11px">Tabs mode: open this game in a second tab of the same browser. Shared: position, car, lights, damage and chat. Not shared: traffic, police, cash, missions. Alt+M opens this window.</div>';
 const q=s=>pan.querySelector(s);ui.name=q('[data-name]');ui.url=q('[data-url]');ui.stat=q('[data-stat]');ui.room=q('[data-room]');ui.list=q('[data-list]');ui.log=q('[data-log]');ui.leave=q('[data-a=leave]');ui.joinBtns=[q('[data-a=join]'),q('[data-a=create]'),q('[data-a=code]')];ui.chat=q('[data-chat]');
 ['keydown','keyup','keypress'].forEach(ev=>pan.addEventListener(ev,e=>{if(e.key!=='Escape')e.stopPropagation()}));
 ui.name.value=cfg.name||'';ui.url.value=cfg.url;const modeSel=q('[data-mode]'),urlRow=q('[data-urlrow]');modeSel.value=cfg.mode;const vis=()=>urlRow.style.display=cfg.mode==='server'?'':'none';vis();
 modeSel.onchange=()=>{cfg.mode=modeSel.value==='server'?'server':'tabs';saveC();vis()};
 const rc=q('[data-radar]'),cc=q('[data-coll]');rc.checked=!!cfg.radar;cc.checked=!!cfg.coll;rc.onchange=()=>{cfg.radar=rc.checked?1:0;saveC()};cc.onchange=()=>{cfg.coll=cc.checked?1:0;saveC()};
 const code=q('[data-code]');
 pan.addEventListener('click',e=>{const a=e.target.closest('[data-a]');if(!a)return;const k=a.dataset.a;if(k==='join')start({});else if(k==='create')start({create:true});else if(k==='code'){const c=code.value.trim();if(c)start({room:c});else setStat('Type a room code first.')}else if(k==='leave'){stop();drawPlayers();drawRoom()}});
 ui.chat.addEventListener('keydown',e=>{if(e.key==='Enter'){const t=ui.chat.value.trim();ui.chat.value='';if(t&&session&&session.status==='online')runChat(t);else if(t)logLine('sys',d=>d.textContent='Join a lobby first.')}});
 btn.onclick=()=>{const o=pan.style.display==='none';pan.style.display=o?'block':'none';if(o)setTimeout(()=>ui.chat&&ui.chat.focus(),30)};
 doc.body.appendChild(btn);doc.body.appendChild(pan);
 addEventListener('keydown',e=>{if(e.altKey&&(e.key==='m'||e.key==='M')&&!e.ctrlKey&&!e.metaKey){e.preventDefault();e.stopImmediatePropagation();btn.onclick()}},true);
 addEventListener('keyup',e=>{if(e.altKey&&(e.key==='m'||e.key==='M'))e.stopImmediatePropagation()},true);
 onStatus('idle');
 // ------------------------------------------------------------------ per frame
 let nT=0;const tick={w:0};
 dzTick.push((dt,t)=>{try{
  dt=Math.min(dt,.1);if(ccd>0)ccd-=dt;
  const on=ok();btn.style.display=on?'block':'none';if(!on&&pan.style.display!=='none')pan.style.display='none';
  if(session&&session.status==='online'){nT-=dt;if(nT<=0){nT=1;drawNearby()}const w=performance.now(),rd=Math.min(.5,(w-(tick.w||w))/1000);tick.w=w;tickRace(rd)}else tick.w=0;
 }catch(e){if(!window.__mpTErr){window.__mpTErr=1;console.warn('[mp+] tick error',e)}}});
 mp.cfg=cfg;mp.start=start;mp.stop=stop;mp.relVec=relVec;mp.say=t=>session&&session.chat(t);mp.cmd=runChat;mp.startRace=startRace;mp.tuple=toTuple;
 console.log('[mp+] multiplayer ready (press Alt+M)');
}catch(e){console.warn('[mp+] disabled:',e)}})();
