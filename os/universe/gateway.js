/* =====================================================================================
   GATEWAYS  ·  doors between worlds that you actually walk through
     var g = OASIS.Gateway(scene, { to: 'aetherreach', radius: 1.7 });
     g.place(x, y, z, yaw);  g.open();  g.update(dt, t, camera);  g.crossed(prev, now) -> bool
   The surface shows the last thing you saw in the world beyond (views are remembered, see link.js),
   or its card art if you have never been. Depth is a parallax window: the picture sits behind the frame.
   Adds no lights: changing the light count makes three r128 rebuild every material in the scene.
   ===================================================================================== */
(function (OASIS) {
  'use strict';
  var U = OASIS.universe, VKEY = 'uni.view.';
  /* remembered views */
  OASIS.views = {
    get: function (id) { return OASIS.store.get(VKEY + U.canon(id), null); },
    set: function (id, url) { OASIS.store.set(VKEY + U.canon(id), url); },
    /* the best picture we have of a world: what you last saw there, else its card art. cb(canvasOrImage) */
    art: function (id, w, h) {
      var c = document.createElement('canvas'); c.width = w; c.height = h; var g = c.getContext('2d');
      var W = U.WORLDS[id] || {}, k = { 'neon-city': 'neonCity', 'digital-wilds': 'digitalWilds', 'shattered-expanse': 'shatteredExpanse', 'crownlands': 'crownlands', 'pelagic-frontier': 'pelagicFrontier', 'aetherreach': 'aetherreach', 'farpoint': 'farpoint' }[id];
      var m = OASIS.worlds && OASIS.worlds.get(id), f = (m && m.art) || (OASIS.art && OASIS.art[k]);
      if (f) { var t = document.createElement('canvas'); t.width = 560; t.height = 760; try { f(t.getContext('2d'), 560, 760, 0); var s = Math.max(w / 560, h / 700); g.drawImage(t, (w - 560 * s) / 2, (h - 700 * s) * 0.45, 560 * s, 760 * s); return c; } catch (e) {} }
      var gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b1020'); gr.addColorStop(0.62, W.hue || '#8cb8ff'); gr.addColorStop(0.64, W.hue2 || '#445'); gr.addColorStop(1, '#05060a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); return c;
    }
  };

  var VS = 'varying vec2 vP; varying vec3 vV; varying vec3 vW; void main(){ vP = position.xy; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; mat3 r = mat3(modelMatrix); vec3 d = w.xyz - cameraPosition; vV = vec3(dot(d,normalize(r[0])), dot(d,normalize(r[1])), dot(d,normalize(r[2]))); gl_Position = projectionMatrix*viewMatrix*w; }';
  var NOISE = 'float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); } float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*ns(p); p=p*2.03+7.1; a*=.5; } return s; } vec3 sp(float x){ return .5+.5*cos(6.28318*(x+vec3(0.,.33,.67))); }';
  var FILM = [
    'uniform sampler2D tView; uniform float uT, uOpen, uR; uniform vec3 uA, uB; varying vec2 vP; varying vec3 vV;', NOISE,
    'void main(){',
    '  float r = length(vP)/uR, a = atan(vP.y, vP.x);',
    '  float wob = fb(vec2(a*1.6 + uT*.25, r*2.4 - uT*.7)) - .5;',
    '  float edge = uOpen*(1.0 + wob*.10);',
    '  if (r > edge) discard;',
    // parallax window: follow the view ray to a picture plane well behind the frame
    '  vec3 v = normalize(vV); float fz = max(abs(v.z), .22); vec2 q = vP/uR + v.xy/fz*sign(1.0)*.85;',
    '  float rim = smoothstep(edge*.55, edge, r);',
    '  vec2 sw = vec2(cos(a*3.0 + uT*1.3 + r*5.0), sin(a*3.0 - uT*1.1 + r*4.0))*rim*rim*.16;',
    '  vec2 uv = q*vec2(.27,.42) + .5 + sw + (vec2(fb(q*2.0+uT*.12), fb(q*2.0-uT*.1+4.0))-.5)*.022;',
    '  uv = clamp(uv, .004, .996);',
    '  vec3 c = texture2D(tView, uv).rgb; c = pow(c, vec3(2.2))*1.35;',
    '  float th = fb(vec2(a*2.5 - uT*.5, r*7.0 - uT*2.2));',
    '  vec3 film = mix(uA, uB, .5 + .5*sin(a*2.0 + uT*.8 + th*3.0)) * (.4 + 1.6*th);',
    '  film = mix(film, sp(a*.318 + r*1.2 - uT*.1), .28);',
    '  c = mix(c, film*1.5, rim*rim*.92);',
    '  c += film * pow(smoothstep(edge*.84, edge, r), 3.0) * 5.0;',
    '  c += uA * exp(-r*4.0) * (1.0 - smoothstep(.55, 1.0, uOpen)) * 6.0;',              // the first spark as it opens
    '  gl_FragColor = vec4(c, 1.0);',
    '  #include <encodings_fragment>',
    '}'].join('\n');
  var GLOW = ['uniform float uT, uOpen, uR; uniform vec3 uA, uB; varying vec2 vP;', NOISE,
    'void main(){ float r = length(vP)/uR, a = atan(vP.y,vP.x); float f = fb(vec2(a*2.0, r*3.0 - uT*1.4));',
    ' float d = abs(r - uOpen); float g = exp(-d*7.5)*.55 + exp(-d*24.0)*1.4; float rays = pow(max(0.0, fb(vec2(a*7.0 + uT*.1, uT*.35)) - .32)*2.0, 2.0)*exp(-max(0.0, r-uOpen)*3.0)*.5;',
    ' vec3 c = mix(uA, uB, .5+.5*sin(a*2.0 - uT*.7 + f*4.0))*(g*(.5+f) + rays*step(uOpen, r)); gl_FragColor = vec4(c*smoothstep(0.02,.25,uOpen)*smoothstep(2.1,1.2,r), 1.0); }'].join('\n');
  var RING = ['uniform float uT, uOpen; uniform vec3 uA, uB; varying vec3 vN2; varying vec3 vE; varying vec2 vU;', NOISE,
    'void main(){ vec3 n = normalize(vN2), e = normalize(vE); if (dot(n,e) < 0.0) n = -n; float f = 1.0 - abs(dot(n,e)); vec3 r = reflect(-e, n);',
    ' float st = smoothstep(.55,.95, sin(r.y*5.0+1.0)*.5+.5)*.8 + .12; vec3 c = mix(vec3(.62,.66,.74), sp(vU.x*2.0 + f*.7 - uT*.05), .55)*st; c += mix(uA,uB,.5+.5*sin(vU.x*25.13+uT*1.5))*pow(f,2.5)*2.4;',
    ' float run = smoothstep(.97, 1.0, sin(vU.x*6.28318*2.0 - uT*2.0)); c += (uA+.4)*run*3.0; gl_FragColor = vec4(c, uOpen);', ' #include <encodings_fragment>', '}'].join('\n');
  var RVS = 'varying vec3 vN2; varying vec3 vE; varying vec2 vU; void main(){ vU = uv; vec4 w = modelMatrix*vec4(position,1.0); vN2 = mat3(modelMatrix)*normal; vE = cameraPosition - w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }';

  function band(R, w, th, N) {   // a true Möbius frame: one half twist on the way round, so it has a single face
    var P = [], uv = [], ix = [], M = 8;
    for (var i = 0; i <= N; i++) { var u = i / N * Math.PI * 2, tw = u / 2 + 0.6, cx = Math.cos(u), sx = Math.sin(u);
      for (var j = 0; j < M; j++) { var a = j / M * Math.PI * 2, x = Math.cos(a) * w, y = Math.sin(a) * th, rr = x * Math.cos(tw) - y * Math.sin(tw), z = x * Math.sin(tw) + y * Math.cos(tw); P.push((R + rr) * cx, (R + rr) * sx, z); uv.push(i / N, j / M); } }
    for (i = 0; i < N; i++) for (j = 0; j < M; j++) { var A = i * M + j, B = i * M + (j + 1) % M, C = A + M, D = B + M; ix.push(A, C, B, C, D, B); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g;
  }

  OASIS.Gateway = function (scene, o) {
    var R = o.radius || 1.7, w = U.WORLDS[o.to] || {}, A = new THREE.Color(w.hue || '#8cb8ff'), B = new THREE.Color(w.hue2 || '#ffffff');
    var root = new THREE.Group(); root.name = 'oasis-gateway'; root.visible = false;
    var un = { uT: { value: 0 }, uOpen: { value: 0 }, uR: { value: R }, uA: { value: A.clone().convertSRGBToLinear() }, uB: { value: B.clone().convertSRGBToLinear() }, tView: { value: null } };
    var tex = new THREE.Texture(OASIS.views.art(o.to, 640, 360)); tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true; un.tView.value = tex;
    var url = OASIS.views.get(o.to); if (url) { var im = new Image(); im.onload = function () { tex.image = im; tex.needsUpdate = true; }; im.src = url; }
    var film = new THREE.Mesh(new THREE.CircleGeometry(R * 1.1, 96), new THREE.ShaderMaterial({ uniforms: un, vertexShader: VS, fragmentShader: FILM, side: THREE.DoubleSide }));
    var glow = new THREE.Mesh(new THREE.PlaneGeometry(R * 4.6, R * 4.6), new THREE.ShaderMaterial({ uniforms: un, vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: GLOW, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    var ring = new THREE.Mesh(band(R * 1.13, R * 0.13, R * 0.026, 160), new THREE.ShaderMaterial({ uniforms: un, vertexShader: RVS, fragmentShader: RING, side: THREE.DoubleSide, transparent: true }));
    // sparks drawn in from the world around it
    var N = 260, ps = new Float32Array(N * 3), sd = new Float32Array(N); for (var i = 0; i < N; i++) { ps[i * 3] = Math.random() * 6.283; ps[i * 3 + 1] = Math.random(); ps[i * 3 + 2] = Math.random() * 2 - 1; sd[i] = Math.random(); }
    var pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(ps, 3)); pg.setAttribute('sd', new THREE.BufferAttribute(sd, 1));
    var sparks = new THREE.Points(pg, new THREE.ShaderMaterial({ uniforms: un, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float sd; uniform float uT, uOpen, uR; varying float vA; varying float vS; void main(){ float k = fract(position.y - uT*(.12+sd*.2)); float r = uR*(uOpen + k*1.5); float a = position.x + k*2.2 + uT*.15; vec4 m = modelViewMatrix*vec4(cos(a)*r, sin(a)*r, position.z*k*uR*1.2, 1.0); vA = (1.0-k)*smoothstep(0.0,.2,1.0-k)*uOpen; vS = sd; gl_PointSize = clamp((14.0 + sd*22.0)*uR/max(.5,-m.z), 1.0, 14.0); gl_Position = projectionMatrix*m; }',
      fragmentShader: 'uniform vec3 uA, uB; varying float vA; varying float vS; void main(){ float d = length(gl_PointCoord-.5); float g = smoothstep(.5,.0,d); gl_FragColor = vec4(mix(uA,uB,vS)*g*g*vA*2.5, 1.0); }' }));
    // a pool of light on the ground
    var pool = new THREE.Mesh(new THREE.CircleGeometry(R * 2.4, 48), new THREE.ShaderMaterial({ uniforms: un, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2,
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }', fragmentShader: 'uniform vec3 uA, uB; uniform float uR, uOpen, uT; varying vec2 vP; void main(){ float r = length(vP*vec2(.8,1.0))/uR; float g = exp(-r*r*1.1)*.34*uOpen*(.9+.1*sin(uT*2.0)); gl_FragColor = vec4(mix(uA,uB,clamp(r*.5,0.0,1.0))*g,1.0); }' }));
    pool.rotation.x = -Math.PI / 2; pool.position.y = -R * 1.1 + 0.04;
    [film, glow, ring, sparks, pool].forEach(function (m) { m.frustumCulled = false; m.userData.noShadow = true; m.castShadow = m.receiveShadow = false; root.add(m); });
    glow.renderOrder = 20; sparks.renderOrder = 21; pool.renderOrder = 19;
    scene.add(root);
    var goal = 0, L = new THREE.Vector3(), g = {
      to: o.to, root: root, radius: R, normal: new THREE.Vector3(0, 0, 1),
      place: function (x, y, z, yaw) { root.position.set(x, y + R * 1.1, z); root.rotation.set(0, yaw || 0, 0); root.updateMatrixWorld(true); g.normal.set(Math.sin(yaw || 0), 0, Math.cos(yaw || 0)); return g; },
      open: function () { goal = 1; root.visible = true; return g; }, close: function () { goal = 0; return g; }, get isOpen() { return goal > 0 && un.uOpen.value > 0.7; }, get amount() { return un.uOpen.value; },
      update: function (dt) { un.uT.value += dt; var v = un.uOpen.value; v += (goal - v) * (1 - Math.exp(-dt * (goal ? 2.6 : 5))); un.uOpen.value = v; ring.rotation.z += dt * 0.12; if (!goal && v < 0.02) root.visible = false; return root.visible; },
      /* did this movement pass through the opening? */
      crossed: function (a, b) {
        if (!g.isOpen) return false; var da = L.copy(a).sub(root.position).dot(g.normal), db = L.copy(b).sub(root.position).dot(g.normal);
        if (da * db > 0 && Math.abs(db) > 0.35) return false; if (Math.abs(da - db) > R * 12) return false;
        L.copy(b).sub(root.position); L.addScaledVector(g.normal, -db); return L.length() < R * 0.98;
      },
      dispose: function () { scene.remove(root); [film, glow, ring, sparks, pool].forEach(function (m) { m.geometry.dispose(); m.material.dispose(); }); tex.dispose(); }
    };
    return g;
  };
})(window.OASIS);
