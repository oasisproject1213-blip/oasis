/* The "Kestrel VX-9": an original procedural hypercar. Lofted clear-coat body with
   cut wheel arches, smoked-glass canopy, full-width light bars, turbine wheels with
   neon rims, rear wing, diffuser, quad exhausts, glowing engine core, a working
   cockpit (seats, yoke, live dash screen) and hover thrusters that fold out of the wheels. */
namespace ND {
  export const CAR = { wheelbase: 2.8, fz: 1.42, rz: -1.38, fr: 0.35, rr: 0.37, fx: 0.86, rx: 0.87, len: 4.7, width: 2.06 };

  export class CarModel {
    readonly root = new THREE.Group();     // positioned by physics
    readonly body = new THREE.Group();     // pitch/roll from suspension
    readonly wheels: { hub: THREE.Group; spin: THREE.Group; front: boolean; side: number; thr: THREE.Mesh }[] = [];
    readonly bodyMat: THREE.MeshPhysicalMaterial;
    readonly dashTex: THREE.CanvasTexture; readonly dashCanvas: HTMLCanvasElement;
    readonly steering = new THREE.Group();
    readonly driver = new THREE.Group();
    private head: THREE.MeshBasicMaterial; private tail: THREE.MeshBasicMaterial; private indL: THREE.MeshBasicMaterial; private indR: THREE.MeshBasicMaterial;
    private exhaustMat: THREE.MeshBasicMaterial; private accentMat: THREE.MeshBasicMaterial; private accent2: THREE.MeshBasicMaterial; private coreMat: THREE.MeshBasicMaterial; private thrMat: THREE.MeshBasicMaterial;
    private glowPlane: THREE.Mesh;
    readonly spot: THREE.SpotLight; readonly tailLight: THREE.PointLight;
    accent = new THREE.Color(0.05, 0.9, 1);
    private disposables: { dispose(): void }[] = [];
    readonly spec: LoftSpec;

    constructor(env: THREE.Texture | null) {
      const keep = <T extends { dispose(): void }>(x: T): T => { this.disposables.push(x); return x; };
      this.bodyMat = keep(new THREE.MeshPhysicalMaterial({ color: 0x1b1d2a, metalness: 0.6, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.05, envMap: env, envMapIntensity: 1.5 }));
      const trim = keep(new THREE.MeshStandardMaterial({ color: 0x07080b, metalness: 0.5, roughness: 0.42, envMap: env }));
      const carbon = keep(new THREE.MeshStandardMaterial({ color: 0x0e1014, metalness: 0.3, roughness: 0.35, envMap: env }));
      const glass = keep(new THREE.MeshPhysicalMaterial({ color: 0x0b1220, metalness: 0.1, roughness: 0.03, transparent: true, opacity: 0.5, envMap: env, envMapIntensity: 2.2, clearcoat: 1, depthWrite: false }));
      const chrome = keep(new THREE.MeshStandardMaterial({ color: 0xb8bcc8, metalness: 1, roughness: 0.16, envMap: env }));
      const tire = keep(new THREE.MeshStandardMaterial({ color: 0x0c0c0d, metalness: 0, roughness: 0.88 }));
      const leather = keep(new THREE.MeshStandardMaterial({ color: 0x1a1418, metalness: 0.1, roughness: 0.6, envMap: env }));
      const caliper = keep(new THREE.MeshStandardMaterial({ color: 0xff5a1a, metalness: 0.3, roughness: 0.4, emissive: 0x2a0800 }));
      this.head = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 3.3, 3.6) }));
      this.tail = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.05, 0.08) }));
      this.indL = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.08, 0) }));
      this.indR = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.08, 0) }));
      this.exhaustMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.1, 0.02) }));
      this.accentMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.15, 2.6, 3.2) }));
      this.accent2 = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 0.2, 2.0) }));
      this.coreMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 2.2, 3.2) }));
      this.thrMat = keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(0, 0, 0) }));

      // ---- body
      const spec: LoftSpec = this.spec = {
        z0: -2.35, z1: 2.35, n: 3.3, tumble: 0.2, sections: 64, ring: 44,
        hw: [[0, 0.84], [0.05, 0.97], [0.2, 1.03], [0.34, 1.01], [0.5, 0.96], [0.66, 0.99], [0.8, 1.01], [0.93, 0.93], [1, 0.66]],
        top: [[0, 0.86], [0.04, 0.93], [0.16, 0.96], [0.3, 0.93], [0.45, 0.86], [0.6, 0.81], [0.7, 0.74], [0.85, 0.66], [0.96, 0.54], [1, 0.44]],
        bot: [[0, 0.32], [0.06, 0.19], [0.5, 0.14], [0.93, 0.17], [1, 0.27]],
        arches: [{ z: CAR.fz, y: CAR.fr, r: 0.47 }, { z: CAR.rz, y: CAR.rr, r: 0.5 }],
        fender: [{ z: CAR.fz, amp: 0.16, w: 0.62 }, { z: CAR.rz, amp: 0.08, w: 0.7 }]
      };
      const bodyGeo = keep(loft(spec));
      const bodyMesh = new THREE.Mesh(bodyGeo, this.bodyMat);
      this.body.add(bodyMesh);
      // smoked canopy (cab-forward teardrop)
      const canSpec: LoftSpec = {
        z0: -1.05, z1: 1.05, n: 2.6, tumble: 0.3, sections: 36, ring: 36,
        hw: [[0, 0.52], [0.2, 0.74], [0.5, 0.78], [0.8, 0.72], [1, 0.5]],
        top: [[0, 0.88], [0.18, 1.04], [0.42, 1.16], [0.6, 1.15], [0.82, 0.96], [1, 0.74]],
        bot: [[0, 0.7], [0.5, 0.62], [1, 0.6]]
      };
      const canGeo = keep(loft(canSpec));
      const canopy = new THREE.Mesh(canGeo, glass); canopy.renderOrder = 2; this.body.add(canopy);
      // roof spine (body colour) and A-pillars
      const spine = new THREE.Mesh(keep(new THREE.BoxGeometry(0.42, 0.03, 1.1)), this.bodyMat); spine.position.set(0, 1.155, 0.0); this.body.add(spine);
      // light bars
      const bar = (mat: THREE.Material, t: number, th0: number, th1: number, n: number, out: number, h: number) => {
        const g = new GeoBuilder(); const N = new THREE.Vector3();
        for (let i = 0; i < n; i++) {
          const a0 = th0 + ((th1 - th0) * i) / n, a1 = th0 + ((th1 - th0) * (i + 1)) / n;
          const p0 = loftPoint(spec, t, a0), p1 = loftPoint(spec, t, a1);
          p0.z += out; p1.z += out;
          N.set(0, 0, Math.sign(out) || 1);
          g.quad(p0.clone().setY(p0.y - h), p1.clone().setY(p1.y - h), p1.clone().setY(p1.y + h), p0.clone().setY(p0.y + h), N, [[0, 0], [1, 0], [1, 1], [0, 1]]);
        }
        const m = new THREE.Mesh(keep(g.build()), mat); this.body.add(m); return m;
      };
      // front: full-width light blade + corner clusters; rear: full-width red bar
      bar(this.head, 0.985, -0.55, Math.PI + 0.55, 20, 0.02, 0.018);
      for (const s of [-1, 1]) {
        const hc = new THREE.Mesh(keep(new THREE.BoxGeometry(0.34, 0.05, 0.06)), this.head); hc.position.set(s * 0.62, 0.5, 2.25); hc.rotation.y = s * 0.35; this.body.add(hc);
        const ind = new THREE.Mesh(keep(new THREE.BoxGeometry(0.16, 0.03, 0.05)), s > 0 ? this.indL : this.indR); ind.position.set(s * 0.8, 0.46, 2.18); ind.rotation.y = s * 0.5; this.body.add(ind);
        const indR = new THREE.Mesh(keep(new THREE.BoxGeometry(0.22, 0.04, 0.04)), s > 0 ? this.indL : this.indR); indR.position.set(s * 0.74, 0.82, -2.33); this.body.add(indR);
      }
      bar(this.tail, 0.008, -0.2, Math.PI + 0.2, 24, -0.03, 0.03);
      // neon accents: sills, hood creases, diffuser
      const line = (mat: THREE.Material, pts: [number, number, number][], w = 0.02) => {
        const g = new GeoBuilder();
        for (let i = 0; i < pts.length - 1; i++) {
          const a = new THREE.Vector3(...pts[i]), b = new THREE.Vector3(...pts[i + 1]);
          const mid = a.clone().add(b).multiplyScalar(0.5), d = b.clone().sub(a), l = d.length();
          const box = new THREE.BoxGeometry(w, w, l); box.lookAt(d); box.translate(mid.x, mid.y, mid.z);
          const p = box.attributes.position as THREE.BufferAttribute, nn = box.attributes.normal as THREE.BufferAttribute;
          const ix = box.index!;
          for (let k = 0; k < ix.count; k++) { const v = ix.getX(k); g.vert(p.getX(v), p.getY(v), p.getZ(v), nn.getX(v), nn.getY(v), nn.getZ(v), 0, 0); }
          box.dispose();
        }
        const m = new THREE.Mesh(keep(g.build()), mat); this.body.add(m); return m;
      };
      for (const s of [-1, 1]) {
        const sill: [number, number, number][] = []; for (let z = -0.9; z <= 0.95; z += 0.15) { const t = (z + 2.35) / 4.7; const p = loftPoint(spec, t, s > 0 ? -0.2 : Math.PI + 0.2); sill.push([p.x + s * 0.012, 0.36, z]); }
        line(this.accentMat, sill, 0.025);
        const crease: [number, number, number][] = []; for (let z = 0.95; z <= 2.15; z += 0.12) { const t = (z + 2.35) / 4.7; const p = loftPoint(spec, t, Math.PI / 2 - s * 0.55); crease.push([p.x, p.y + 0.006, z]); }
        line(this.accentMat, crease, 0.016);
      }
      line(this.accent2, [[-0.7, 0.3, -2.34], [0.7, 0.3, -2.34]], 0.03);
      // side intakes + mirrors
      for (const s of [-1, 1]) {
        const intake = new THREE.Mesh(keep(new THREE.BoxGeometry(0.06, 0.26, 0.62)), trim); intake.position.set(s * 0.99, 0.56, -0.62); intake.rotation.y = s * -0.12; this.body.add(intake);
        const mir = new THREE.Mesh(keep(new THREE.BoxGeometry(0.22, 0.08, 0.13)), this.bodyMat); mir.position.set(s * 0.98, 0.9, 0.78); mir.rotation.y = s * 0.2; this.body.add(mir);
      }
      // engine louvres + glowing core seen through them
      for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(keep(new THREE.BoxGeometry(1.0, 0.02, 0.07)), trim); l.position.set(0, 0.965, -1.25 - i * 0.14); l.rotation.x = -0.35; this.body.add(l); }
      const core = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.18, 0.18, 0.9, 16)), this.coreMat); core.rotation.z = Math.PI / 2; core.position.set(0, 0.82, -1.6); this.body.add(core);
      // rear wing on swan-neck struts
      const wing = new THREE.Mesh(keep(new THREE.BoxGeometry(1.92, 0.04, 0.34)), carbon); wing.position.set(0, 1.12, -2.08); wing.rotation.x = 0.1; this.body.add(wing);
      const wingEdge = new THREE.Mesh(keep(new THREE.BoxGeometry(1.92, 0.012, 0.012)), this.accent2); wingEdge.position.set(0, 1.105, -2.25); this.body.add(wingEdge);
      for (const s of [-1, 1]) { const st = new THREE.Mesh(keep(new THREE.BoxGeometry(0.03, 0.28, 0.12)), carbon); st.position.set(s * 0.5, 1.0, -2.0); st.rotation.x = -0.4; this.body.add(st); const ep = new THREE.Mesh(keep(new THREE.BoxGeometry(0.02, 0.16, 0.4)), carbon); ep.position.set(s * 0.97, 1.1, -2.08); this.body.add(ep); }
      // diffuser fins + quad exhausts
      for (let i = -3; i <= 3; i++) { const f = new THREE.Mesh(keep(new THREE.BoxGeometry(0.02, 0.1, 0.42)), carbon); f.position.set(i * 0.2, 0.27, -2.14); this.body.add(f); }
      for (const x of [-0.42, -0.26, 0.26, 0.42]) {
        const tip = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.055, 0.06, 0.22, 12, 1, true)), chrome); tip.rotation.x = Math.PI / 2; tip.position.set(x, 0.36, -2.3); this.body.add(tip);
        const glow = new THREE.Mesh(keep(new THREE.CircleGeometry(0.05, 12)), this.exhaustMat); glow.position.set(x, 0.36, -2.36); glow.rotation.y = Math.PI; this.body.add(glow);
      }
      // front splitter
      const split = new THREE.Mesh(keep(new THREE.BoxGeometry(1.7, 0.03, 0.3)), carbon); split.position.set(0, 0.17, 2.2); this.body.add(split);

      // ---- cockpit
      const dashC = document.createElement('canvas'); dashC.width = 512; dashC.height = 192; this.dashCanvas = dashC;
      this.dashTex = keep(new THREE.CanvasTexture(dashC));
      const dashMat = keep(new THREE.MeshStandardMaterial({ color: 0x0a0b0f, roughness: 0.85, metalness: 0.1, envMapIntensity: 0.15 }));
      const dash = new THREE.Mesh(keep(new THREE.BoxGeometry(1.36, 0.1, 0.34)), dashMat); dash.position.set(0, 0.8, 0.62); dash.rotation.x = -0.12; this.body.add(dash);
      const screen = new THREE.Mesh(keep(new THREE.PlaneGeometry(0.36, 0.135)), keep(new THREE.MeshBasicMaterial({ map: this.dashTex, color: new THREE.Color(1.4, 1.4, 1.4) })));
      screen.position.set(0.38, 0.875, 0.66); screen.rotation.set(-0.5, Math.PI, 0); this.body.add(screen);
      const hud = new THREE.Mesh(keep(new THREE.BoxGeometry(1.2, 0.012, 0.02)), this.accentMat); hud.position.set(0, 0.86, 0.79); this.body.add(hud);
      const console = new THREE.Mesh(keep(new THREE.BoxGeometry(0.22, 0.28, 0.8)), trim); console.position.set(0, 0.5, 0.15); this.body.add(console);
      for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(keep(new THREE.BoxGeometry(0.04, 0.01, 0.04)), i % 2 ? this.accentMat : this.accent2); b.position.set(-0.05 + (i % 2) * 0.1, 0.645, 0.1 + Math.floor(i / 2) * 0.08); this.body.add(b); }
      for (const s of [-1, 1]) {
        const seat = new THREE.Group();
        const base = new THREE.Mesh(keep(new THREE.BoxGeometry(0.5, 0.12, 0.52)), leather); base.position.set(0, 0.42, 0); seat.add(base);
        const back = new THREE.Mesh(keep(new THREE.BoxGeometry(0.5, 0.62, 0.12)), leather); back.position.set(0, 0.72, -0.28); back.rotation.x = -0.28; seat.add(back);
        const bol = new THREE.Mesh(keep(new THREE.BoxGeometry(0.06, 0.5, 0.12)), this.accent2); bol.position.set(0.24, 0.72, -0.27); bol.rotation.x = -0.28; seat.add(bol);
        seat.position.set(s * 0.38, 0, -0.25); this.body.add(seat);
      }
      // yoke steering wheel
      this.steering.position.set(0.38, 0.84, 0.34); this.steering.rotation.x = -0.45;
      const rimG = keep(new THREE.TorusGeometry(0.17, 0.018, 8, 24, Math.PI * 1.25)); const rim = new THREE.Mesh(rimG, leather); rim.rotation.z = -Math.PI * 0.125 + Math.PI; this.steering.add(rim);
      const hubm = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12)), trim); hubm.rotation.x = Math.PI / 2; this.steering.add(hubm);
      const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(0.05, 0.004, 6, 20)), this.accentMat); ring.position.z = -0.022; this.steering.add(ring);
      for (const s of [-1, 1]) { const sp = new THREE.Mesh(keep(new THREE.BoxGeometry(0.13, 0.02, 0.012)), trim); sp.position.set(s * 0.09, 0, 0); this.steering.add(sp); }
      this.body.add(this.steering);
      // a seated driver silhouette for exterior views
      const suit = keep(new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.7 }));
      const torso = new THREE.Mesh(keep(new THREE.BoxGeometry(0.4, 0.5, 0.24)), suit); torso.position.set(0, 0.74, -0.2); torso.rotation.x = -0.25; this.driver.add(torso);
      const headM = new THREE.Mesh(keep(new THREE.SphereGeometry(0.12, 12, 10)), suit); headM.position.set(0, 1.07, -0.12); this.driver.add(headM);
      const visor = new THREE.Mesh(keep(new THREE.BoxGeometry(0.2, 0.04, 0.02)), this.accentMat); visor.position.set(0, 1.08, -0.01); this.driver.add(visor);
      this.driver.position.set(0.38, 0, 0); this.body.add(this.driver);

      // ---- wheels: tyre, turbine rim with neon ring, disc + caliper, hover thruster
      const tyreProfile = (r: number, w: number) => { const pts: THREE.Vector2[] = []; const k = 10; for (let i = 0; i <= k; i++) { const a = (i / k) * Math.PI; pts.push(new THREE.Vector2(r - 0.1 + Math.sin(a) * 0.1, (-Math.cos(a) * w) / 2)); } return pts; };
      for (const [front, side] of [[true, 1], [true, -1], [false, 1], [false, -1]] as [boolean, number][]) {
        const r = front ? CAR.fr : CAR.rr, w = front ? 0.27 : 0.33;
        const hub = new THREE.Group(), spin = new THREE.Group();
        hub.position.set(side * (front ? CAR.fx : CAR.rx), r, front ? CAR.fz : CAR.rz);
        const ty = new THREE.Mesh(keep(new THREE.LatheGeometry(tyreProfile(r, w), 28)), tire); ty.rotation.z = Math.PI / 2; spin.add(ty);
        const disc = new THREE.Mesh(keep(new THREE.CylinderGeometry(r - 0.075, r - 0.075, 0.03, 28)), chrome); disc.rotation.z = Math.PI / 2; disc.position.x = side * 0.08; spin.add(disc);
        for (let i = 0; i < 10; i++) { const sp = new THREE.Mesh(keep(new THREE.BoxGeometry(0.02, r - 0.12, 0.045)), carbon); sp.position.set(side * 0.1, (r - 0.12) / 2, 0); sp.rotation.y = side * 0.5; const piv = new THREE.Group(); piv.rotation.x = (i / 10) * TAU; piv.add(sp); spin.add(piv); }
        const capm = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 12)), chrome); capm.rotation.z = Math.PI / 2; capm.position.x = side * 0.115; spin.add(capm);
        const nr = new THREE.Mesh(keep(new THREE.TorusGeometry(r - 0.085, 0.008, 6, 40)), this.accentMat); nr.rotation.y = Math.PI / 2; nr.position.x = side * 0.11; spin.add(nr);
        hub.add(spin);
        const cal = new THREE.Mesh(keep(new THREE.BoxGeometry(0.06, 0.16, 0.1)), caliper); cal.position.set(side * 0.02, 0.12, front ? -0.12 : 0.12); hub.add(cal);
        const thr = new THREE.Mesh(keep(new THREE.CircleGeometry(r - 0.11, 24)), this.thrMat); thr.rotation.y = side * Math.PI / 2; thr.position.x = -side * 0.05; hub.add(thr);
        this.body.add(hub);
        this.wheels.push({ hub, spin, front, side, thr });
      }
      // underglow quad (also drives the street glow uniform)
      const ug = new THREE.ShaderMaterial({ uniforms: { uC: G.uGlowCol, uK: G.uGlow }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `uniform vec3 uC; uniform float uK; varying vec2 vUv; void main(){ vec2 d = (vUv - .5)*vec2(1.6, 1.); float a = exp(-dot(d,d)*7.) * uK; gl_FragColor = vec4(uC*a*1.2, 1.); }` });
      keep(ug);
      this.glowPlane = new THREE.Mesh(keep(new THREE.PlaneGeometry(3.2, 5.6)), ug); this.glowPlane.rotation.x = -Math.PI / 2; this.glowPlane.position.y = 0.03; this.glowPlane.layers.set(LAYER_NOREFLECT);
      this.root.add(this.glowPlane);

      this.root.add(this.body);
      this.root.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
      // headlight spot (lights the built-in-material world: traffic, people, props)
      this.spot = new THREE.SpotLight(0xfff2e0, 60, 70, 0.42, 0.55, 1.6);
      this.spot.position.set(0, 0.6, 2.0); this.spot.target.position.set(0, 0, 14);
      this.root.add(this.spot); this.root.add(this.spot.target);
      this.tailLight = new THREE.PointLight(0xff1020, 0, 6, 2); this.tailLight.position.set(0, 0.7, -2.6); this.root.add(this.tailLight);
    }

    setColor(c: THREE.Color): void { this.bodyMat.color.copy(c); }
    setAccent(c: THREE.Color): void {
      this.accent.copy(c);
      this.accentMat.color.setRGB(c.r * 3, c.g * 3, c.b * 3);
      G.uGlowCol.value.copy(c);
    }

    /** lights and effects, called every frame */
    lights(state: { brake: number; reverse: boolean; left: boolean; right: boolean; t: number; nitro: number; hover: number; rpm: number; headOn: boolean }): void {
      const blink = Math.floor(state.t * 2.6) % 2 === 0;
      const ind = (on: boolean) => on && blink ? 3.0 : 0.12;
      this.indL.color.setRGB(ind(state.left), ind(state.left) * 0.42, 0);
      this.indR.color.setRGB(ind(state.right), ind(state.right) * 0.42, 0);
      const b = 1.4 + state.brake * 4.5;
      this.tail.color.setRGB(b, 0.05 + (state.reverse ? 2.5 : 0), 0.08 + (state.reverse ? 2.5 : 0));
      this.tailLight.intensity = state.brake * 3 + (state.reverse ? 2 : 0);
      const h = state.headOn ? 1 : 0.05;
      this.head.color.setRGB(3.2 * h + 0.1, 3.3 * h + 0.1, 3.6 * h + 0.12);
      this.spot.intensity = state.headOn ? 60 : 0;
      const ex = 0.15 + state.rpm * 0.4 + state.nitro * 3.5;
      this.exhaustMat.color.setRGB(ex * 1.4, ex * 0.45 + state.nitro * 1.2, ex * 0.1 + state.nitro * 3);
      const pulse = 0.75 + 0.25 * Math.sin(state.t * (4 + state.rpm * 10));
      this.coreMat.color.setRGB(0.3 * pulse, (2 + state.nitro * 2) * pulse, 3.2 * pulse);
      this.accent2.color.setRGB(3.0, 0.2 + state.nitro, 2.0);
      this.thrMat.color.setRGB(state.hover * 0.4, state.hover * 2.4 * pulse, state.hover * 3.4 * pulse);
      G.uGlow.value = 0.8 + state.hover * 1.4 + state.nitro * 0.6;
    }

    /** wheel spin, steer, suspension travel, hover fold */
    pose(spin: number, steer: number, travel: number[], hover: number): void {
      for (let i = 0; i < 4; i++) {
        const w = this.wheels[i];
        w.spin.rotation.x = spin * (w.front ? CAR.rr / CAR.fr : 1);
        const fold = hover * (Math.PI / 2) * -w.side;
        w.hub.rotation.set(0, w.front ? steer * (1 - hover) : 0, fold, 'YZX');
        w.hub.position.y = (w.front ? CAR.fr : CAR.rr) + travel[i] + hover * 0.1;
      }
      this.steering.rotation.z = -steer * 2.4;
    }
    showInterior(cockpit: boolean): void { this.driver.visible = !cockpit; }
    dispose(): void { this.disposables.forEach((d) => d.dispose()); }
  }
}
