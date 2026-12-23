/* NEON DRIVE classic · GFX+ (p70)  ·  three extra post effects that the V26a pipeline did not have. Plain script, loaded after cinematic.js.
     1. Depth motion blur   per-pixel re-projection of the previous camera, so buildings, kerbs and the sky streak correctly when you turn or
                            drive fast (the old CINE pass only has a radial zoom blur). Scales with speed, skipped on camera cuts.
     2. Bokeh depth of field  gather blur from the same 24-bit depth the wet-reflection pass uses, with bright-light weighting so neon
                            signs turn into soft discs. On automatically in photo mode (P), cinema cam (B), shops and the title orbit;
                            optional (off by default) during normal driving.
     3. Volumetric neon haze  height fog integrated along each view ray (denser at street level), tinted by nearby bright signs so the
                            air itself glows pink/cyan in the rain. Not true volumetrics: a depth-based approximation in screen space.
   Each is a full-screen pass inserted before the CINE pass (haze first, then blur/DOF). Everything is wrapped in try/catch: if anything is missing the game runs
   exactly as before. Settings live in localStorage 'nd_gfxp' and appear under GRAPHICS in the settings panel. Low quality turns both off. */
(()=>{try{
 if(typeof comp==='undefined'||!comp||typeof GFXM==='undefined'||!GFXM.ok||!GFXM.ok.d24||!GFXM.rtS||!GFXM.rtS.depthTexture||!THREE.ShaderPass){console.warn('[gfx+] skipped: needs the HDR pipeline with depth');return}
 let O={mb:1,dof:1,dofPlay:0,haze:1,beams:1};try{Object.assign(O,JSON.parse(localStorage.getItem('nd_gfxp')||'{}'))}catch(e){}
 const save=()=>{try{localStorage.setItem('nd_gfxp',JSON.stringify(O))}catch(e){}};
 const FS=`uniform sampler2D tDiffuse,tDepth;uniform mat4 uProjInv,uCamW,uPrevVP;uniform vec2 uRes;
uniform float uMB,uMBN,uDof,uFocus,uAper,uMaxR,uDN;varying vec2 vUv;
vec3 vpos(vec2 uv,float d){vec4 q=uProjInv*vec4(uv*2.-1.,min(d,.99999)*2.-1.,1.);return q.xyz/q.w;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float coc(float dist){return clamp(uAper*abs(dist-uFocus)/max(dist,.05),0.,1.)*uMaxR;}
void main(){
 float d=texture2D(tDepth,vUv).r;vec3 vp=vpos(vUv,d);float dist=-vp.z;vec3 col=texture2D(tDiffuse,vUv).rgb;float j=ign(gl_FragCoord.xy);
 if(uDof>.001){
  float c0=coc(dist);vec3 acc=col;float ws=1.;
  for(int i=0;i<32;i++){if(float(i)>=uDN)break;
   float fi=float(i);float r=sqrt((fi+.5)/uDN)*uMaxR;float a=fi*2.3999632+j*6.2831853;
   vec2 su=vUv+vec2(cos(a),sin(a))*r/uRes;
   float sd=texture2D(tDepth,su).r;float sdist=-vpos(su,sd).z;float sc=coc(sdist);
   float w=clamp(max(sc,c0)-r+1.,0.,1.);
   if(sdist>dist+.3)w*=clamp(c0/max(sc,1.),0.,1.);   // blurred background must not smear over a sharper foreground
   vec3 s=texture2D(tDiffuse,su).rgb;float L=dot(s,vec3(.3333));w*=1.+min(L*L*2.5,5.);
   acc+=s*w;ws+=w;}
  col=acc/ws;
 }else if(uMB>.001){
  vec4 wp=uCamW*vec4(vp,1.);vec4 pc=uPrevVP*vec4(wp.xyz,1.);
  if(pc.w>.0001){
   vec2 vel=(vUv-(pc.xy/pc.w*.5+.5))*uMB;float l=length(vel);if(l>.05)vel*=.05/l;
   if(length(vel*uRes)>1.2){vec3 acc=vec3(0.);for(int i=0;i<12;i++){if(float(i)>=uMBN)break;float t=(float(i)+.5+(j-.5))/uMBN-.5;acc+=texture2D(tDiffuse,clamp(vUv+vel*t,vec2(.001),vec2(.999))).rgb;}col=acc/uMBN;}
  }
 }
 gl_FragColor=vec4(col,1.);}`;
 const P=new THREE.ShaderPass({uniforms:{tDiffuse:{value:null},tDepth:{value:GFXM.rtS.depthTexture},uProjInv:{value:new THREE.Matrix4()},uCamW:{value:new THREE.Matrix4()},uPrevVP:{value:new THREE.Matrix4()},uRes:{value:new THREE.Vector2(2,2)},uMB:{value:0},uMBN:{value:8},uDof:{value:0},uFocus:{value:12},uAper:{value:.5},uMaxR:{value:8},uDN:{value:24}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:FS});
 const U=P.uniforms,inv=new THREE.Matrix4(),prev=new THREE.Matrix4(),lastPos=new THREE.Vector3(),tmp=new THREE.Vector3();
 let have=0,lastShot=-9,lastCtx='',dofK=0,focus=12,lt=performance.now(),active={mb:0,dof:0};
 const photo=()=>document.body.classList.contains('ph');
 const render=P.render.bind(P);
 P.render=function(r,wb,rb,dt,ma){
  const n=performance.now(),d=Math.min(.1,(n-lt)/1e3);lt=n;
  const q=GFXM.q&&GFXM.q.eff||'high',low=q==='low',pr=GFXM.pr||1;
  cam.updateMatrixWorld();inv.copy(cam.matrixWorld).invert();
  const inGame=mode!==2&&typeof run!=='undefined';
  // ---- depth of field target: photo mode / cinema cam / shop / title orbit (and optionally while driving)
  const cine=photo()||CIN.on||(typeof inShop!=='undefined'&&inShop)||!run;
  const gt=(GFXM.gov&&GFXM.gov.tier)||0;
  const want=(!low&&inGame&&O.dof&&(cine||O.dofPlay)&&(gt<3||photo()||CIN.on))?(cine?1:.45):0;
  dofK+=(want-dofK)*Math.min(1,d*5);
  // focus on the player's car (or the person on foot); smoothed so cuts do not pump
  tmp.set(pl.x,(typeof TER!=='undefined'?TER.cy:0)+.8,pl.z);const fd=Math.max(1.5,cam.position.distanceTo(tmp));focus+=(fd-focus)*Math.min(1,d*6);
  // ---- motion blur: only for real driving frames, never across a camera cut / teleport
  const ctx=[mode,CIN.on,CIN.shot,typeof inShop!=='undefined'&&inShop,run,onFoot].join();
  const cut=!have||ctx!==lastCtx||cam.position.distanceTo(lastPos)>30;
  lastCtx=ctx;lastPos.copy(cam.position);
  const sp=Math.abs(pl.v||0),sf=Math.max(0,Math.min(1,(sp-6)/40));
  let mbS=(!low&&inGame&&O.mb&&gt<2&&!cut&&run&&dofK<.05&&!photo())?(onFoot?.22:.18+.5*sf):0;
  if(typeof pl!=='undefined'&&pl.dead)mbS=0;
  active.mb=mbS>.001?1:0;active.dof=dofK>.02?1:0;
  if(!active.mb&&!active.dof){prev.multiplyMatrices(cam.projectionMatrix,inv);have=1;this.__skip=1;return skipRender.call(this,r,wb,rb)}
  this.__skip=0;
  U.tDepth.value=GFXM.rtS.depthTexture;U.uProjInv.value.copy(cam.projectionMatrixInverse);U.uCamW.value.copy(cam.matrixWorld);U.uPrevVP.value.copy(prev);
  const w=rb.width,h=rb.height;U.uRes.value.set(w,h);
  U.uMB.value=active.dof?0:mbS;U.uMBN.value=q==='ultra'||q==='4k'?12:q==='high'?9:6;
  U.uDof.value=active.dof?dofK:0;U.uFocus.value=focus;U.uAper.value=(photo()||CIN.on?.9:.7)*Math.min(1,dofK*1.3);
  U.uMaxR.value=Math.max(3,Math.min(26,h*.012*(photo()?1.5:1)));U.uDN.value=q==='ultra'||q==='4k'?32:q==='high'?24:16;
  prev.multiplyMatrices(cam.projectionMatrix,inv);have=1;
  render(r,wb,rb,dt,ma)};
 // when nothing is active, pass the image through untouched (a plain copy) instead of running the heavy shader
 const copyMat=new THREE.ShaderMaterial({uniforms:{tDiffuse:{value:null}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform sampler2D tDiffuse;varying vec2 vUv;void main(){gl_FragColor=texture2D(tDiffuse,vUv);}',depthTest:false,depthWrite:false});
 const fq=new THREE.FullScreenQuad(copyMat);
 function skipRender(r,wb,rb){copyMat.uniforms.tDiffuse.value=rb.texture;r.setRenderTarget(this.renderToScreen?null:wb);fq.render(r)}

 // ---- 3. volumetric neon haze (own pass, runs before blur/DOF)
 const HFS=`uniform sampler2D tDiffuse,tDepth;uniform mat4 uProjInv,uCamW;uniform vec2 uRes;uniform float uDen,uFall,uGlow,uMax,uHN,uHI;uniform vec3 uHP,uHD,uHR;varying vec2 vUv;
vec3 vpos(vec2 uv,float d){vec4 q=uProjInv*vec4(uv*2.-1.,min(d,.99999)*2.-1.,1.);return q.xyz/q.w;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){
 float d=texture2D(tDepth,vUv).r;vec3 col=texture2D(tDiffuse,vUv).rgb;
 if(d<.99998){
  vec3 vp=vpos(vUv,d);float L=length(vp);vec3 wp=(uCamW*vec4(vp,1.)).xyz;float y0=uCamW[3].y,y1=wp.y,dy=y1-y0;
  float k=uFall;float avg=abs(dy*k)<.002?exp(-k*y0):(exp(-k*y0)-exp(-k*y1))/(k*dy);   // mean of exp(-k*y) along the ray
  float f=clamp((1.-exp(-uDen*max(avg,0.)*L))*uMax*1.6,0.,uMax);
  float j=ign(gl_FragCoord.xy);vec3 sc=vec3(0.);float R=uRes.y*.07;
  for(int i=0;i<10;i++){if(float(i)>=uHN)break;float a=(float(i)+j)*2.3999632;float r=(.35+.65*fract(float(i)*.618+j))*R;vec3 s=texture2D(tDiffuse,vUv+vec2(cos(a),sin(a))*r/uRes).rgb;sc+=max(s-.55,0.);}
  sc/=uHN;vec3 tint=vec3(.10,.05,.20)+sc*uGlow;
  col=mix(col,tint+col*.35,f);
  if(uHI>.001){   // two headlight cones scattered in the haze, marched along the view ray and cut off at the first surface
   vec3 ro=uCamW[3].xyz,rd=(wp-ro)/max(L,.001);float tm=min(L,60.),st=tm/12.,acc=0.;
   for(int i=0;i<12;i++){float t=(float(i)+j)*st;vec3 p=ro+rd*t;float fog=.35+exp(-uFall*max(p.y,0.));
    for(int k2=0;k2<2;k2++){vec3 ap=uHP+uHR*(k2==0?.72:-.72);vec3 v=p-ap;float s=dot(v,uHD);
     if(s>.4&&s<48.){float r=length(v-uHD*s),rad=.3+s*.28,q=clamp(1.-r/rad,0.,1.);float fa=1.-s/48.;acc+=q*q*fa*fa*fog*smoothstep(1.,9.,s);}}}
   col+=vec3(1.,.9,.72)*min(acc*st*uHI*.08,.45);
  }
 }
 gl_FragColor=vec4(col,1.);}`;
 const H=new THREE.ShaderPass({uniforms:{tDiffuse:{value:null},tDepth:{value:GFXM.rtS.depthTexture},uProjInv:{value:new THREE.Matrix4()},uCamW:{value:new THREE.Matrix4()},uRes:{value:new THREE.Vector2(2,2)},uDen:{value:.004},uFall:{value:.035},uGlow:{value:2.2},uMax:{value:.5},uHN:{value:8},uHI:{value:0},uHP:{value:new THREE.Vector3()},uHD:{value:new THREE.Vector3()},uHR:{value:new THREE.Vector3()}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:HFS});
 const hrender=H.render.bind(H);
 H.render=function(r,wb,rb,dt,ma){
  const q=GFXM.q&&GFXM.q.eff||'high';
  const gt=(GFXM.gov&&GFXM.gov.tier)||0;
  if(!O.haze||q==='low'||gt>=3||typeof mode==='undefined'||mode===2||!(typeof run!=='undefined'))return skipRender.call(this,r,wb,rb);
  const u=H.uniforms;u.tDepth.value=GFXM.rtS.depthTexture;u.uProjInv.value.copy(cam.projectionMatrixInverse);u.uCamW.value.copy(cam.matrixWorld);
  u.uRes.value.set(rb.width,rb.height);u.uHN.value=gt>=2?4:q==='ultra'||q==='4k'?10:q==='high'?8:6;
  // headlight cones: only for the player's car while driving
  let hi=0;try{if(O.beams&&gt<1&&!onFoot&&run&&mode!==2&&!inShop&&!pl.dead&&!(typeof GAR!=='undefined'&&GAR.on)&&!(typeof FLR!=='undefined'&&FLR.on)&&!CIN.on)hi=1}catch(e){}
  if(hi){const fx=Math.sin(pl.h),fz=-Math.cos(pl.h),y=(typeof TER!=='undefined'?TER.cy:0)+.75;
   u.uHP.value.set(pl.x+fx*2.1,y,pl.z+fz*2.1);u.uHD.value.set(fx*.99,-.07,fz*.99).normalize();u.uHR.value.set(-fz,0,fx);}
  u.uHI.value=hi*(q==='med'?.8:1);
  hrender(r,wb,rb,dt,ma)};
 GFXM.haze=H;
 const at=GFXM.cp?comp.passes.indexOf(GFXM.cp):-1;
 if(at>0){comp.insertPass(H,at);comp.insertPass(P,at+1)}else{comp.addPass(H);comp.addPass(P)}
 // ---- pass gating: a disabled pass is skipped by the composer entirely (no copy). Decided once per frame after the camera has moved (tileCull runs after view).
 const gov=GFXM.gov=GFXM.gov||{tier:0,auto:1,fps:60};
 const qv=new THREE.Quaternion(),lq=new THREE.Quaternion(),lp2=new THREE.Vector3();let haveCam=0;
 const plan=()=>{try{
  const q=GFXM.q&&GFXM.q.eff||'high',low=q==='low',gt=gov.tier||0;
  cam.updateMatrixWorld();cam.getWorldQuaternion(qv);
  const moved=!haveCam||cam.position.distanceTo(lp2)>.03||2*Math.acos(Math.min(1,Math.abs(qv.dot(lq))))>.0015;
  lp2.copy(cam.position);lq.copy(qv);haveCam=1;
  const inGame=typeof mode!=='undefined'&&mode!==2&&typeof run!=='undefined';
  const cine=photo()||CIN.on||(typeof inShop!=='undefined'&&inShop)||!run;
  const wantDof=!low&&inGame&&O.dof&&(cine||O.dofPlay)&&(gt<3||photo()||CIN.on);
  P.enabled=!!(dofK>.02||wantDof||(O.mb&&!low&&inGame&&run&&moved&&gt<2));
  H.enabled=!!(O.haze&&!low&&inGame&&gt<3);
 }catch(e){P.enabled=true;H.enabled=true}};
 try{const tc0=tileCull;tileCull=function(){const r=tc0.apply(this,arguments);plan();return r}}catch(e){console.warn('[gfx+] gating off',e)}
 GFXM.fxp=P;GFXM.fxpO=O;GFXM.fxpActive=active;
 // ---- settings UI (under GRAPHICS, next to the existing toggles)
 const ui=()=>{const a=document.getElementById('gad');if(!a||document.getElementById('gmb'))return !!document.getElementById('gmb');
  a.parentElement.insertAdjacentHTML('afterend','<label>Motion blur (depth)<input type="checkbox" id="gmb"'+(O.mb?' checked':'')+'></label><label>Bokeh depth of field (photo, cinema, shops)<input type="checkbox" id="gdof"'+(O.dof?' checked':'')+'></label><label>Depth of field while driving<input type="checkbox" id="gdp"'+(O.dofPlay?' checked':'')+'></label><label>Volumetric neon haze<input type="checkbox" id="ghz"'+(O.haze?' checked':'')+'></label><label>Visible headlight beams<input type="checkbox" id="gbm"'+(O.beams?' checked':'')+'></label>');
  document.getElementById('gmb').onchange=e=>{O.mb=+e.target.checked;save()};document.getElementById('gdof').onchange=e=>{O.dof=+e.target.checked;save()};document.getElementById('gdp').onchange=e=>{O.dofPlay=+e.target.checked;save()};document.getElementById('ghz').onchange=e=>{O.haze=+e.target.checked;save()};document.getElementById('gbm').onchange=e=>{O.beams=+e.target.checked;save()};return true};
 let tries=0;const iv=setInterval(()=>{if(ui()||++tries>40)clearInterval(iv)},500);
 console.log('[gfx+] haze + motion blur + bokeh DOF ready');
}catch(e){console.warn('[gfx+] disabled:',e)}})();
