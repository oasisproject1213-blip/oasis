/* =====================================================================================
   O-WORK SCENE · the living view behind the start page: a mirror lake, mountains and a sky.
     OW.scene.set(name, now)   one of OW.scene.names. Colours, light and planets melt from one view to the next
     OW.scene.run(on)          moves on the start page, holds still behind an open file (then it costs nothing)
   One fragment shader. It draws below screen size at 30 frames a second, lowers its size when a computer
   struggles, and settles for a still picture if that isn't enough. Without WebGL the CSS sky in suite.css stays.
   ===================================================================================== */
(function (OW) {
  'use strict';
  var doc = document, box = OW.el('<div class="scene" aria-hidden="true"><div class="photo"></div><canvas></canvas><i></i></div>'), cv = box.querySelector('canvas'); doc.body.insertBefore(box, doc.body.firstChild);
  function c(h) { return [1, 3, 5].map(function (i) { var v = parseInt(h.substr(i, 2), 16) / 255; return v * v; }); }   // roughly linear light
  /* top, mid, low: sky · hill: mountains · glow: light on the horizon · body: x, height, size of the planet, sun or moon
     kind: how much planet, sun, moon · more: rings, aurora, stars, cloud */
  var V = {
    crown: { top: '#0a0d2b', mid: '#33407f', low: '#f0a98a', hill: '#151a38', glow: '#ff9d6b', tint: '#ffd9b8', body: [.40, .375, .225], kind: [1, 0, 0], more: [1, 0, .8, .55] },
    aurora: { top: '#02060f', mid: '#0a2436', low: '#1f5a63', hill: '#04101a', glow: '#2f9d8f', tint: '#cfe9ff', body: [-.52, .47, .028], kind: [0, 0, 1], more: [0, 1, 1, .12] },
    gold: { top: '#23305f', mid: '#b0647a', low: '#ffc27a', hill: '#2a1c33', glow: '#ffa040', tint: '#fff0cc', body: [.30, .115, .058], kind: [0, 1, 0], more: [0, 0, .12, .9] },
    rose: { top: '#37406f', mid: '#a784ad', low: '#ffc7bd', hill: '#3b2f4f', glow: '#ff9fae', tint: '#fff0ea', body: [.44, .36, .085], kind: [0, 0, 1], more: [0, 0, .2, .8] },
    day: { top: '#164a8f', mid: '#4a8fcb', low: '#cfe6f2', hill: '#23405c', glow: '#fff2d6', tint: '#ffffff', body: [.46, .43, .03], kind: [0, 1, 0], more: [0, 0, 0, 1] },
    moon: { top: '#050813', mid: '#141f3d', low: '#48618c', hill: '#070c18', glow: '#6d8cc4', tint: '#eef3ff', body: [.34, .33, .12], kind: [0, 0, 1], more: [0, 0, 1, .5] }
  };
  var FS = 'precision highp float;uniform vec2 R;uniform float T,I;uniform vec2 M;uniform vec3 top,mid,low,hill,glow,tint,body,kind;uniform vec4 more;uniform vec4 spot;uniform vec3 spotc;' +
    'float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}' +
    'float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}' +
    'float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n2(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return s;}' +
    'float rg(float x,float s){float a=.5,v=0.;for(int i=0;i<6;i++){v+=a*(1.-abs(2.*n2(vec2(x,s))-1.));x=x*2.13+3.7;a*=.5;}return pow(v,1.25);}' +
    'vec3 sky(vec2 p){float y=max(p.y,0.);vec2 b=body.xy*vec2(min(1.,R.x/R.y/1.5),1.)+vec2(M.x*.012,M.y*.008-(1.-I)*.16);' +
    'vec3 col=mix(low,mid,smoothstep(0.,.27,y));col=mix(col,top,smoothstep(.16,.66,y));float dx=p.x-b.x*.6;col+=glow*exp(-y*7.5)*(.18+.5*exp(-dx*dx*2.2))*I;' +
    'if(more.z>.01){vec2 g=p*vec2(150.);vec2 id=floor(g);float s=h1(id);float tw=.65+.35*sin(T*1.4+s*90.);vec2 o=fract(g)-.5+(vec2(h1(id+3.1),h1(id+7.7))-.5)*.6;col+=more.z*step(.965,s)*smoothstep(.22,.0,length(o))*tw*smoothstep(.05,.4,y)*(.35+2.*fract(s*37.))*vec3(.85,.92,1.);' +
    'float mk=floor(T/9.),mt0=fract(T/9.)*9.;if(mt0<1.1&&more.z>.4){vec2 dr=normalize(vec2(h1(vec2(mk,2.))>.5?.9:-.9,-.34));vec2 hd=vec2((h1(vec2(mk,1.))-.5)*1.1-dr.x*.35,.36+.12*h1(vec2(mk,5.)))+dr*mt0*.62;vec2 md=p-hd;float al=dot(md,-dr);float pr=length(md+dr*al);col+=vec3(.9,.95,1.)*smoothstep(.0026,.0,pr)*step(0.,al)*pow(max(0.,1.-al/.17),2.)*sin(3.14*mt0/1.1)*1.5;}float mw=exp(-pow((p.x*.55+p.y-.35)*4.,2.));col+=more.z*mw*pow(fb(p*5.+3.),2.)*.12*mix(vec3(.6,.7,1.),glow+.2,.35);}' +
    'if(more.y>.01){vec3 au=vec3(0);for(int i=0;i<3;i++){float k=float(i);float w=p.x*1.15+k*.9;float base=.13+.055*k+.1*(n2(vec2(w*1.25+T*.035,k*7.))-.5)+.05*sin(w*2.1+T*.09+k);float d=y-base;float ray=.45+.55*n2(vec2(w*17.+sin(T*.12+k)*1.5+d*3.,T*.22+k*5.));float v=smoothstep(-.012,.02,d)*exp(-max(d,0.)*(6.2-k));float seg=smoothstep(.28,.72,n2(vec2(w*.95-T*.02,k*3.+T*.015)));au+=v*ray*seg*mix(vec3(.05,.95,.5),vec3(.5,.16,.95),smoothstep(.02,.3,d));}col+=more.y*au*.85;}' +
    'vec2 q=p-b;float r=body.z,d=length(q)/r;' +
    'if(kind.x>.01){float a=-.36;vec2 e=vec2(cos(a)*q.x-sin(a)*q.y,sin(a)*q.x+cos(a)*q.y)/r;vec2 f=vec2(e.x,e.y/.19);float rr=length(f);float rb=smoothstep(1.32,1.4,rr)*smoothstep(2.22,2.14,rr);float grain=.45+.55*n2(vec2(rr*34.,1.))*(.6+.4*n2(vec2(rr*9.,4.)));grain*=1.-.85*smoothstep(.03,.0,abs(rr-1.86));float lit=.55+.45*smoothstep(1.6,-1.6,e.x);vec3 rc=mix(tint,glow+.25,.35)*grain*lit;float ra=rb*grain*.85*more.x*kind.x*I;float sh=smoothstep(1.02,.94,length(vec2(e.x-.55,e.y*1.-.12)*vec2(.72,1.)));if(e.y>0.)col=mix(col,rc*(1.-.75*sh),ra);' +
    'float px=2.4/(R.y*r);if(d<1.+px){vec3 n=vec3(e,sqrt(max(0.,1.-d*d)));float bands=fb(vec2(n.x*1.1+n.z*.4,n.y*6.+fb(vec2(n.x*3.,n.y*4.))*1.1));float bd=.5+.5*sin(n.y*19.+bands*3.2);bd=mix(bd,n2(vec2(n.x*1.6+bands*2.,n.y*46.)),.26);vec3 sc=mix(mix(mid*1.4,glow,.45),tint,bd*.55+bands*.25);float l=clamp(dot(n,normalize(vec3(-.72,-.18,.52)))*1.15+.06,0.,1.);l*=l*.5+.5;vec3 pc=sc*l*1.05+top*.35;float rs=smoothstep(.10,.0,abs(n.y-.16-.1*n.x*n.x));pc*=1.-.42*rs*more.x;float rim=pow(1.-n.z,3.);pc+=mix(glow,tint,.4)*rim*(l*.9+.05);pc=mix(pc,col,.10+.22*smoothstep(.2,-.9,e.y));col=mix(col,pc,smoothstep(1.+px,1.-px,d)*kind.x*I);}' +
    'col+=glow*.10*exp(-max(d-1.,0.)*4.)*kind.x*step(1.,d);if(e.y<=0.)col=mix(col,rc,ra);}' +
    'if(kind.y>.01){float hl=max(d-1.,0.);col+=kind.y*I*(tint*exp(-hl*1.1)*.55+glow*exp(-hl*.28)*.42);col=mix(col,tint*1.35,smoothstep(1.03,.97,d)*kind.y);}' +
    'if(kind.z>.01){float mt=fb(q/r*2.2+5.)*.75+fb(q/r*6.)*.25;vec3 mc=tint*(.62+.55*smoothstep(.56,.36,mt))*(1.-.35*pow(min(d,1.),4.));float ed=2.4/(R.y*r);col+=kind.z*(tint*.10+glow*.10)*exp(-max(d-1.,0.)*1.1);col=mix(col,mc,smoothstep(1.+ed,1.-ed,d)*kind.z*.94*I);}' +
    'if(more.w>.01){float cy=y*4.6;float cl=fb(vec2(p.x*1.25+T*.006,cy*1.3+T*.002)+fb(vec2(p.x*2.2-T*.004,cy))*.7);float cm=smoothstep(.40,.78,cl)*smoothstep(.02,.12,y)*smoothstep(.62,.24,y);vec3 cc=mix(mix(mid,low,.6),tint*.95,smoothstep(.45,.85,cl))+glow*.16*exp(-y*4.);col=mix(col,cc,cm*.72*more.w);}' +
    'if(y<.30)for(int i=0;i<3;i++){float k=float(i);float x=p.x*(1.15+k*.35)+k*13.3+M.x*(.004+.006*k);float s=k*9.1+2.;float v=.42+.58*smoothstep(.0,.75,abs(p.x-.08*k+.05));float a=.40-.105*k;float hh=(rg(x,s)-.36)*a*v+.012*(2.-k);' +
    'float w=smoothstep(-.0016,.0016,hh-y);if(w>0.){float hx=(rg(x+.012,s)-.36)*a*v+.012*(2.-k);float sl=(hh-hx)*70.*sign(b.x+.001);vec2 tq=vec2(x*8.5+y*3.,y*20.-x*2.);float t1=fb(tq),t2=fb(tq+vec2(.16*sign(b.x+.001),.05));float cr=clamp((t1-t2)*5.+sl*.35+.30,0.,1.);float hz=.56-.24*k;vec3 mc=mix(hill,mix(low,mid,.45),hz);mc*=.80+.34*cr;mc+=(glow*.62+tint*.16)*cr*cr*(.40-.10*k)*smoothstep(.0,.07,y);float sn=smoothstep(.115,.20,y+.07*(t1-.5))*smoothstep(.36,.62,cr+.25*t2);mc=mix(mc,mix(low,tint,.6)*(.42+.5*cr),sn*.55*(1.-.3*k));mc=mix(mc,low+glow*.12,exp(-y*(26.+10.*k))*.55);col=mix(col,mc,w);}}' +
    'return col;}' +
    'void main(){vec2 u=gl_FragCoord.xy/R;float H=R.x<R.y?.52:.50;vec2 p=vec2((u.x-.5)*R.x/R.y,u.y-H);vec3 col;' +
    'if(R.x<R.y*1.1)p.x*=1.25;' +
    'if(p.y>=0.)col=sky(p);else{float z=.10/(-p.y+.004);vec2 w=vec2(p.x*(z*7.+9.),z*9.+p.y*-120.);float n=n2(w*vec2(.55,1.6)+vec2(T*.10,T*.42))+.5*n2(w*vec2(1.7,2.7)-vec2(T*.16,-T*.55))-.75;float far=smoothstep(.0,.14,-p.y);vec2 s=vec2(p.x+n*.010*far,-p.y*(1.02)+n*(.010+.050*far));col=sky(vec2(s.x,max(s.y,.0015)));float fr=mix(.92,.40,smoothstep(0.,.5,-p.y));col=col*fr+top*.12*(1.-fr);col+=(glow*.5+tint*.25)*pow(max(n+.32,0.),5.)*.55*exp(p.y*5.);col+=low*.22*exp(p.y*70.);if(spot.z>.005){vec2 sd=vec2((p.x-spot.x)/.20,(p.y-spot.y)/.15);col+=spotc*spot.z*exp(-dot(sd,sd))*(.20+1.5*pow(max(n+.34,0.),3.));}}' +
    'col*=1.-.30*pow(length((u-.5)*vec2(1.05,1.)),2.6);col=col*(1.+col*.12)/(1.+col*.30);col=sqrt(max(col,0.));col+=(h1(gl_FragCoord.xy+fract(T))-.5)/200.;gl_FragColor=vec4(col*(.25+.75*I),1.);}';
  var gl = null, loc = {}, U = ['top', 'mid', 'low', 'hill', 'glow', 'tint', 'body', 'kind', 'more'], now = null, from = null, to = null, mixAt = 0, t0 = performance.now(), raf = 0, on = false, still = false, scale = .85, last = 0, born = 0, slow = 0, seen = 0, mouse = [0, 0], eye = [0, 0], name = '', lamp = { x: 0, y: -.35, z: 0, c: [1, 1, 1] }, goal = { x: 0, y: -.35, z: 0, c: [1, 1, 1] };
  function flat(v) { return U.map(function (k) { return typeof v[k] === 'string' ? c(v[k]) : v[k].slice(); }); }
  function start() {
    gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' }); if (!gl) return false;
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }
    var p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}')); var f = sh(gl.FRAGMENT_SHADER, FS); gl.attachShader(p, f); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('[o-work] scene', gl.getShaderInfoLog(f)); gl = null; return false; }
    gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); var a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    U.concat(['R', 'T', 'I', 'M', 'spot', 'spotc']).forEach(function (k) { loc[k] = gl.getUniformLocation(p, k); }); return true;
  }
  cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); gl = null; box.classList.remove('live'); }); cv.addEventListener('webglcontextrestored', function () { if (start()) kick(); });
  function ease(x) { x = Math.min(1, Math.max(0, x)); return 1 - Math.pow(1 - x, 3); }
  function quiet() { return still || doc.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function draw(t) {
    if (!gl || !to) return; var k = Math.min(1.5, devicePixelRatio || 1) * scale, w = Math.max(2, Math.round(Math.min(1920, innerWidth * k))), h = Math.max(2, Math.round(w * innerHeight / Math.max(1, innerWidth)));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h);
    var m = quiet() ? 1 : ease((t - mixAt) / 1600); now = to.map(function (v, i) { return v.map(function (x, j) { return from ? from[i][j] + (x - from[i][j]) * m : x; }); });
    U.forEach(function (n, i) { gl[now[i].length === 4 ? 'uniform4fv' : 'uniform3fv'](loc[n], now[i]); });
    eye[0] += (mouse[0] - eye[0]) * .05; eye[1] += (mouse[1] - eye[1]) * .05; if (!born) born = t;
    var f = quiet() ? 1 : .11; if (lamp.z < .02) { lamp.x = goal.x; lamp.y = goal.y; lamp.c = goal.c.slice(); } ['x', 'y', 'z'].forEach(function (q) { lamp[q] += (goal[q] - lamp[q]) * f; }); lamp.c = lamp.c.map(function (v, i) { return v + (goal.c[i] - v) * f; }); gl.uniform4f(loc.spot, lamp.x, lamp.y, lamp.z, 0); gl.uniform3fv(loc.spotc, lamp.c);
    gl.uniform2f(loc.R, w, h); gl.uniform1f(loc.T, (t - t0) / 1000 + 40); gl.uniform1f(loc.I, quiet() ? 1 : ease((t - born) / 2400)); gl.uniform2f(loc.M, eye[0], eye[1]); gl.drawArrays(gl.TRIANGLES, 0, 3); box.classList.add('live');
  }
  function loop(t) {
    raf = 0; if (!on || doc.hidden || !gl) return; raf = requestAnimationFrame(loop); var gap = t - last; if (gap < 30) return; last = t; draw(t);
    /* struggling computers: smaller, smaller, then a still picture */
    if (gap < 1000 && ++seen > 8) { slow = slow * .9 + gap * .1; if (seen > 26 && slow > 58) { if (scale > .6) { scale *= .8; seen = 0; slow = 0; } else { still = true; scale = .85; from = null; cancelAnimationFrame(raf); raf = 0; draw(t); } } }
  }
  function kick() { if (!gl) return; if (!on || quiet()) { requestAnimationFrame(draw); return; } if (!raf) { last = performance.now(); seen = 0; raf = requestAnimationFrame(loop); } }
  addEventListener('pointermove', function (e) { mouse = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]; }, { passive: true });
  addEventListener('resize', kick); doc.addEventListener('visibilitychange', kick);
  OW.scene = {                                  // scale: how much of the screen's sharpness it draws; still: gave up moving
    names: Object.keys(V), look: V,
    /* a name from V, 'plain', or { photo: url } */
    set: function (n, at) {
      var ph = n && n.photo; box.querySelector('.photo').style.backgroundImage = ph ? 'url("' + ph + '")' : ''; box.dataset.kind = ph ? 'photo' : V[n] ? 'live' : 'plain'; if (!V[n]) { name = ''; on = false; return; }
      if (n === name) return; if (!gl && !start()) return; from = name && !at ? now : null; to = flat(V[n]); name = n; mixAt = performance.now(); if (from && !on) from = null; kick();
    },
    /* the water lights up under a card: an element and a #colour, or nothing to put it out */
    light: function (n, hex) { if (!n) { goal.z = 0; if (quiet()) kick(); return; } var q = n.getBoundingClientRect(); goal = { x: ((q.left + q.width / 2) / innerWidth - .5) * innerWidth / innerHeight, y: Math.max(-.46, Math.min(-.06, .5 - q.bottom / innerHeight - .03)), z: 1, c: /^#[0-9a-f]{6}$/i.test(hex) ? c(hex) : [1, 1, 1] }; if (quiet()) kick(); },
    run: function (y) { y = y && !!name; if (on === y) return; on = y; if (!y && from) { from = null; } kick(); }, state: function () { return { name: name, moving: !!raf, still: still, scale: scale, gl: !!gl }; }
  };
})(window.OW);
