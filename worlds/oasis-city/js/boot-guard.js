/* NEON DRIVE classic · BOOT GUARD (0.5.6-dev). Loaded twice: once before js/game.js (records the first uncaught errors) and once right after it
   (checks that game.js ran to its end). If it did not, the screen would stay black with a confusing follow-up error; this shows the FIRST error instead,
   with a copy button, so a failure can be reported precisely. It changes nothing when the game starts normally. */
(()=>{try{
 if(!window.__bg){const B=window.__bg={errs:[],t0:Date.now()};
  addEventListener('error',e=>{if(B.errs.length<6)B.errs.push((e.message||'error')+(e.filename?'\n  at '+String(e.filename).split('/').slice(-2).join('/')+':'+e.lineno+':'+e.colno:'')+(e.error&&e.error.stack?'\n'+String(e.error.stack).split('\n').slice(0,6).join('\n'):''))},true);
  addEventListener('unhandledrejection',e=>{if(B.errs.length<6)B.errs.push('promise: '+(e.reason&&e.reason.stack||e.reason))});
  return}
 const B=window.__bg;let dead=false;try{void FLY}catch(e){dead=true}
 B.ok=!dead;if(!dead)return;
 const first=B.errs[0]||'(no error captured; the game script stopped early)';
 console.error('[boot-guard] game.js did not finish loading. First error:\n'+first);
 const d=document.createElement('div');d.style.cssText='position:fixed;inset:0;z-index:99999;background:#0a0618f2;color:#ffe;font:13px/1.45 ui-monospace,Consolas,monospace;padding:24px;overflow:auto;white-space:pre-wrap';
 d.innerHTML='<b style="font:700 20px system-ui;color:#ff4d8d">NEON DRIVE could not start</b>\n\nThe game script stopped before it finished loading. First error:\n\n<span id="bgE" style="color:#7ff"></span>\n\nTry a hard refresh (Ctrl+Shift+R). If it happens again, copy this text and send it.\n\n<button id="bgC" style="font:700 14px system-ui;padding:8px 14px">COPY ERROR</button> <button onclick="location.reload()" style="font:700 14px system-ui;padding:8px 14px">RELOAD</button>';
 const add=()=>{document.body.appendChild(d);d.querySelector('#bgE').textContent=B.errs.join('\n\n')||first;d.querySelector('#bgC').onclick=()=>{const t=B.errs.join('\n\n')+'\n'+navigator.userAgent;try{navigator.clipboard.writeText(t)}catch(e){const r=document.createRange();r.selectNodeContents(d.querySelector('#bgE'));getSelection().removeAllRanges();getSelection().addRange(r)}}};
 if(document.body)add();else addEventListener('DOMContentLoaded',add);
}catch(e){}})();
