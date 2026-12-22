/* Street level: wet road surface, kerbed sidewalks, street lamps with light shafts,
   traffic signals, and street furniture (vending machines, info kiosks, food stalls,
   benches, bollards, steam vents, alley cables with lanterns). */
namespace ND {
  export type InteractKind = 'vending' | 'kiosk' | 'stall' | 'arcade' | 'car';
  export interface Interactable { x: number; y: number; z: number; kind: InteractKind; label: string; id: number; }
  export interface SignalHead { i: number; j: number; ns: boolean; base: number; }

  export class Streets {
    readonly group = new THREE.Group();
    interactables: Interactable[] = [];
    lamps: { x: number; z: number; ox: number; oz: number; c: THREE.Color }[] = [];
    vents: THREE.Vector3[] = [];
    splats: Splat[] = [];
    heads: SignalHead[] = [];
    signalMesh: THREE.InstancedMesh | null = null;
    private disposables: { dispose(): void }[] = [];
    private body = new GeoBuilder();
    private glow = new GeoBuilder().attr('aCol', 3).attr('aP', 2);
    private rng: Rng;

    constructor(private L: Layout, private col: CollisionWorld, private mats: { road: THREE.Material; walk: THREE.Material; plaza: THREE.Material; prop: THREE.Material; neon: THREE.Material; blink: THREE.Material; beam: THREE.Material }) {
      this.rng = new Rng(L.p.seed ^ 0x5eed5);
    }

    generate(): void {
      const L = this.L;
      // the road surface: one big plane under everything
      const pad = 140, W = L.maxX - L.minX + pad * 2, D = L.maxZ - L.minZ + pad * 2;
      const pg = new THREE.PlaneGeometry(W, D, 1, 1); pg.rotateX(-Math.PI / 2); pg.translate((L.minX + L.maxX) / 2, 0, (L.minZ + L.maxZ) / 2);
      const road = new THREE.Mesh(pg, this.mats.road); road.layers.set(LAYER_NOREFLECT); road.name = 'road';
      this.group.add(road); this.disposables.push(pg);
      // sidewalk slabs (kerb 15 cm)
      const walk = new GeoBuilder(), plaza = new GeoBuilder();
      for (const b of [...L.blocks, ...L.outer]) {
        const gb = b.kind === 'plaza' || b.kind === 'park' ? plaza : walk;
        gb.prism([{ x: b.x0, z: b.z0 }, { x: b.x1, z: b.z0 }, { x: b.x1, z: b.z1 }, { x: b.x0, z: b.z1 }], 0, 0.15);
        this.col.addSlab(b.x0, b.z0, b.x1, b.z1, 0.15);
      }
      for (const [gb, m] of [[walk, this.mats.walk], [plaza, this.mats.plaza]] as [GeoBuilder, THREE.Material][]) {
        const g = gb.build(); const mesh = new THREE.Mesh(g, m); mesh.layers.set(LAYER_NOREFLECT); this.group.add(mesh); this.disposables.push(g);
      }
      // world boundary (invisible walls beyond the outskirts)
      const o = 60;
      this.col.addBox(L.minX - o - 40, L.minZ - o - 40, L.maxX + o + 40, L.minZ - o, 0, 999);
      this.col.addBox(L.minX - o - 40, L.maxZ + o, L.maxX + o + 40, L.maxZ + o + 40, 0, 999);
      this.col.addBox(L.minX - o - 40, L.minZ - o, L.minX - o, L.maxZ + o, 0, 999);
      this.col.addBox(L.maxX + o, L.minZ - o, L.maxX + o + 40, L.maxZ + o, 0, 999);

      this.lampsAndSignals();
      this.furniture();
      this.finish();
    }

    /** lamp positions along every block edge, kerb side; signals at every intersection */
    private lampsAndSignals(): void {
      const L = this.L, r = this.rng;
      const lampPos: { x: number; z: number; ox: number; oz: number; c: THREE.Color }[] = [];
      for (const b of L.blocks) {
        const warm = b.district === District.Industrial || b.district === District.Residential;
        const c = warm ? new THREE.Color(1, 0.62, 0.3) : new THREE.Color(0.72, 0.86, 1);
        const sides: [number, number, number, number, number, number][] = [
          [b.x0, b.z0, b.x1, b.z0, 0, -1], [b.x1, b.z0, b.x1, b.z1, 1, 0], [b.x1, b.z1, b.x0, b.z1, 0, 1], [b.x0, b.z1, b.x0, b.z0, -1, 0]
        ];
        for (const [ax, az, bx, bz, ox, oz] of sides) {
          const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round((len - 14) / 24));
          for (let k = 0; k <= n; k++) {
            const t = 7 + ((len - 14) * k) / n;
            const x = ax + ((bx - ax) / len) * t - ox * 0.7, z = az + ((bz - az) / len) * t - oz * 0.7;
            lampPos.push({ x, z, ox, oz, c });
          }
        }
      }
      this.lamps = lampPos;
      // lamp model (pole + arm + head housing), arm along +x
      const lg = new GeoBuilder();
      lg.cyl(0, 0, 0.13, 0.09, 0, 7.2, 8);
      lg.box(-0.06, 7.05, -0.06, 2.4, 7.2, 0.06);
      lg.box(1.6, 6.85, -0.25, 2.7, 7.1, 0.25);
      const lgeo = lg.build();
      const lamps = new THREE.InstancedMesh(lgeo, this.mats.prop, lampPos.length);
      const hgeo = new THREE.BoxGeometry(1.0, 0.08, 0.42); hgeo.translate(2.15, 6.82, 0);
      const ph = new Float32Array(lampPos.length).fill(-1), cc = new Float32Array(lampPos.length * 3);
      const beamGeo = new THREE.ConeGeometry(4.6, 6.8, 20, 1, true); beamGeo.translate(0, -3.4, 0); beamGeo.translate(2.15, 6.8, 0);
      const heads = new THREE.InstancedMesh(hgeo, this.mats.blink, lampPos.length);
      const beams = new THREE.InstancedMesh(beamGeo, this.mats.beam, lampPos.length);
      lampPos.forEach((l, i) => {
        const yaw = Math.atan2(l.oz, l.ox) * -1;
        M1.compose(V1.set(l.x, 0.15, l.z), Q1.setFromAxisAngle(V2.set(0, 1, 0), yaw), V3.set(1, 1, 1));
        lamps.setMatrixAt(i, M1); heads.setMatrixAt(i, M1); beams.setMatrixAt(i, M1);
        cc[i * 3] = l.c.r * 1.4; cc[i * 3 + 1] = l.c.g * 1.4; cc[i * 3 + 2] = l.c.b * 1.4;
        this.col.addCircle(l.x, l.z, 0.18, 0, 7);
        this.splats.push({ x: l.x + l.ox * 2.1, z: l.z + l.oz * 2.1, r: 9, c: l.c, k: 0.55 });
      });
      hgeo.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1)); hgeo.setAttribute('aCol', new THREE.InstancedBufferAttribute(cc, 3));
      const bc = new Float32Array(cc); beamGeo.setAttribute('aCol', new THREE.InstancedBufferAttribute(bc, 3));
      for (const m of [lamps, heads, beams]) { m.frustumCulled = false; m.instanceMatrix.needsUpdate = true; this.group.add(m); }
      beams.layers.set(LAYER_NOREFLECT);
      this.disposables.push(lgeo, hgeo, beamGeo);

      // traffic signals
      const sigBody = new GeoBuilder();
      const lightPos: THREE.Vector3[] = [];
      for (let i = 0; i < L.gx.length; i++) for (let j = 0; j < L.gz.length; j++) {
        const cx = L.gx[i], cz = L.gz[j], wx = L.roadsX[i].width / 2, wz = L.roadsZ[j].width / 2;
        // four approaches: along +z, -z (NS) and +x, -x (EW)
        const app: [number, number][] = [[0, 1], [0, -1], [1, 0], [-1, 0]];
        for (const [dx, dz] of app) {
          // skip approaches that come from outside the grid
          if (dz === 1 && j === 0) continue; if (dz === -1 && j === L.gz.length - 1) continue;
          if (dx === 1 && i === 0) continue; if (dx === -1 && i === L.gx.length - 1) continue;
          const ns = dz !== 0;
          const half = ns ? wx : wz, cross = ns ? wz : wx;
          const rx = -dz, rz = dx; // right of travel
          // pole at the far right corner, arm reaching back over the lanes
          const px = cx + dx * (cross + 0.9) + rx * (half + 0.9), pz = cz + dz * (cross + 0.9) + rz * (half + 0.9);
          sigBody.cyl(px, pz, 0.14, 0.12, 0.15, 6.4, 8);
          const ax = px - rx * (half * 0.75), az = pz - rz * (half * 0.75);
          sigBody.obox((px + ax) / 2, 6.25, (pz + az) / 2, Math.abs(rx) * half * 0.38 + 0.07, 0.07, Math.abs(rz) * half * 0.38 + 0.07, 0);
          const hx = px - rx * (half * 0.55), hz = pz - rz * (half * 0.55);
          sigBody.obox(hx, 5.35, hz, ns ? 0.28 : 0.2, 0.85, ns ? 0.2 : 0.28, 0);
          this.col.addCircle(px, pz, 0.2, 0, 6.4);
          const base = lightPos.length / 3;
          for (let k = 0; k < 3; k++) lightPos.push(new THREE.Vector3(hx - dx * 0.22, 5.9 - k * 0.52, hz - dz * 0.22));
          this.heads.push({ i, j, ns, base: base * 3 });
        }
      }
      const sg = sigBody.build(); const sm = new THREE.Mesh(sg, this.mats.prop); this.group.add(sm); this.disposables.push(sg);
      const lg2 = new THREE.SphereGeometry(0.2, 8, 6);
      const lm = new THREE.MeshBasicMaterial({ color: 0xffffff });
      this.signalMesh = new THREE.InstancedMesh(lg2, lm, lightPos.length);
      lightPos.forEach((p, i) => { M1.makeTranslation(p.x, p.y, p.z); this.signalMesh!.setMatrixAt(i, M1); this.signalMesh!.setColorAt(i, C1.setRGB(0.1, 0.1, 0.1)); });
      this.signalMesh.frustumCulled = false;
      this.group.add(this.signalMesh); this.disposables.push(lg2, lm);
      void r;
    }

    /** set colours of the R/Y/G lamps; state: 0 green, 1 yellow, 2 red */
    setSignal(h: SignalHead, state: number): void {
      const m = this.signalMesh; if (!m) return;
      const cols = [[3.2, 0.15, 0.1], [3.2, 1.8, 0.1], [0.1, 3.0, 1.2]];
      for (let k = 0; k < 3; k++) {
        const on = (k === 0 && state === 2) || (k === 1 && state === 1) || (k === 2 && state === 0);
        const c = cols[k], f = on ? 1 : 0.06;
        m.setColorAt(h.base / 3 * 3 + k, C1.setRGB(c[0] * f, c[1] * f, c[2] * f));
      }
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }

    private furniture(): void {
      const L = this.L, r = this.rng, B = this.body, Gl = this.glow;
      const glowBox = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: THREE.Color, mode = 0) => { Gl.set('aCol', c.r, c.g, c.b).set('aP', r.next(), mode); Gl.box(x0, y0, z0, x1, y1, z1); };
      let id = 0;
      for (const b of L.blocks) {
        const sides: [number, number, number, number, number, number][] = [
          [b.x0, b.z0, b.x1, b.z0, 0, -1], [b.x1, b.z0, b.x1, b.z1, 1, 0], [b.x1, b.z1, b.x0, b.z1, 0, 1], [b.x0, b.z1, b.x0, b.z0, -1, 0]
        ];
        const market = b.district === District.Market, core = b.district === District.Core;
        for (const [ax, az, bx, bz, ox, oz] of sides) {
          const len = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / len, tz = (bz - az) / len;
          let t = r.range(9, 16);
          while (t < len - 9) {
            // building-side zone, 5 m in from the kerb
            const x = ax + tx * t - ox * 4.9, z = az + tz * t - oz * 4.9;
            const wallBehind = !this.col.free(x - ox * 1.4, z - oz * 1.4, 0.3, 0.5, 2);
            const k = r.next();
            const yaw = Math.atan2(ox, oz); // front faces the street
            if (wallBehind && k < (market ? 0.32 : 0.2)) {
              // vending machine
              const c = r.pick([new THREE.Color(0.1, 0.9, 1), new THREE.Color(1, 0.2, 0.5), new THREE.Color(1, 0.9, 0.75), new THREE.Color(1, 0.5, 0.1)]);
              B.obox(x, 1.15, z, 0.6, 1.0, 0.42, yaw);
              const fx = x + ox * 0.43, fz = z + oz * 0.43;
              Gl.set('aCol', c.r * 0.8, c.g * 0.8, c.b * 0.8).set('aP', r.next(), 3); Gl.obox(fx, 1.35, fz, 0.5, 0.62, 0.02, yaw);
              Gl.set('aCol', 1, 1, 1).set('aP', r.next(), 0); Gl.obox(fx, 0.55, fz, 0.3, 0.06, 0.03, yaw);
              this.col.addCircle(x, z, 0.65, 0, 2.2);
              this.interactables.push({ x: fx + ox * 0.5, y: 1.2, z: fz + oz * 0.5, kind: 'vending', label: 'Buy a drink', id: id++ });
              this.splats.push({ x: x + ox * 2, z: z + oz * 2, r: 3.5, c, k: 0.5 });
              t += r.range(6, 14);
            } else if (wallBehind && k < (market ? 0.42 : 0.27) && r.chance(0.6)) {
              // info kiosk
              B.obox(x, 1.25, z, 0.3, 1.1, 0.22, yaw);
              const c = new THREE.Color(0.2, 0.85, 1);
              Gl.set('aCol', c.r, c.g, c.b).set('aP', r.next(), 3); Gl.obox(x + ox * 0.23, 1.55, z + oz * 0.23, 0.24, 0.5, 0.01, yaw);
              this.col.addCircle(x, z, 0.35, 0, 2.3);
              this.interactables.push({ x: x + ox * 0.8, y: 1.4, z: z + oz * 0.8, kind: 'kiosk', label: 'Read the city guide', id: id++ });
              this.splats.push({ x: x + ox * 1.5, z: z + oz * 1.5, r: 3, c, k: 0.35 });
              t += r.range(8, 16);
            } else if (market && wallBehind && k < 0.55 && len > 30) {
              // food stall with awning and paper lanterns
              const c = r.pick([new THREE.Color(1, 0.3, 0.12), new THREE.Color(1, 0.12, 0.45), new THREE.Color(1, 0.62, 0.15)]);
              const sx = x + ox * 0.3, sz = z + oz * 0.3;
              B.obox(sx, 0.6, sz, 1.6, 0.45, 0.55, yaw);
              B.obox(sx + ox * 0.2, 2.65, sz + oz * 0.2, 1.8, 0.06, 1.0, yaw);
              for (const s of [-1.5, 1.5]) B.obox(sx + tx * s, 1.6, sz + tz * s, 0.05, 1.05, 0.05, yaw);
              Gl.set('aCol', c.r, c.g, c.b).set('aP', r.next(), 0); Gl.obox(sx + ox * 1.1, 2.55, sz + oz * 1.1, 1.8, 0.07, 0.03, yaw);
              for (let q = -1; q <= 1; q++) { Gl.set('aCol', 1, 0.35, 0.12).set('aP', r.next(), 3); Gl.cyl(sx + tx * q * 1.1 + ox * 1.05, sz + tz * q * 1.1 + oz * 1.05, 0.2, 0.2, 2.05, 2.45, 8); }
              const hxx = Math.abs(tx) * 1.7 + Math.abs(ox) * 0.7, hzz = Math.abs(tz) * 1.7 + Math.abs(oz) * 0.7;
              this.col.addBox(sx - hxx, sz - hzz, sx + hxx, sz + hzz, 0, 1.0);
              this.interactables.push({ x: sx + ox * 1.5, y: 1.2, z: sz + oz * 1.5, kind: 'stall', label: 'Order street food', id: id++ });
              this.vents.push(new THREE.Vector3(sx - ox * 0.1, 1.3, sz - oz * 0.1));
              this.splats.push({ x: sx + ox * 1.8, z: sz + oz * 1.8, r: 6, c, k: 0.6 });
              t += r.range(10, 18);
            } else if (k < 0.62 && !wallBehind) {
              t += 4;
            } else if (k < 0.7) {
              // bench at the kerb side between lamps
              const bx2 = ax + tx * t - ox * 1.1, bz2 = az + tz * t - oz * 1.1;
              B.obox(bx2, 0.6, bz2, 1.0, 0.06, 0.25, Math.atan2(tx, tz) + Math.PI / 2);
              B.obox(bx2, 0.38, bz2, 0.9, 0.22, 0.18, Math.atan2(tx, tz) + Math.PI / 2);
              this.col.addCircle(bx2, bz2, 0.45, 0, 0.7);
              t += r.range(6, 12);
            } else if (k < 0.78) {
              const bx2 = ax + tx * t - ox * 1.0, bz2 = az + tz * t - oz * 1.0;
              B.cyl(bx2, bz2, 0.3, 0.3, 0.15, 1.05, 10);
              this.col.addCircle(bx2, bz2, 0.32, 0, 1.05);
              t += r.range(7, 14);
            } else if (k < 0.86 && (core || market)) {
              // glowing bollards
              for (let q = 0; q < 3; q++) {
                const px = ax + tx * (t + q * 1.6) - ox * 0.5, pz = az + tz * (t + q * 1.6) - oz * 0.5;
                B.cyl(px, pz, 0.12, 0.12, 0.15, 0.85, 8);
                glowBox(px - 0.11, 0.8, pz - 0.11, px + 0.11, 0.92, pz + 0.11, core ? new THREE.Color(0.1, 0.8, 1) : new THREE.Color(1, 0.3, 0.6), 3);
                this.col.addCircle(px, pz, 0.14, 0, 0.9);
              }
              t += r.range(8, 14);
            } else if (k < 0.92) {
              // steam vent grate in the sidewalk
              const vx = ax + tx * t - ox * 2.8, vz = az + tz * t - oz * 2.8;
              B.box(vx - 0.5, 0.15, vz - 0.5, vx + 0.5, 0.17, vz + 0.5);
              this.vents.push(new THREE.Vector3(vx, 0.2, vz));
              t += r.range(10, 20);
            } else t += r.range(4, 9);
          }
        }
        // alleys: dumpsters, cables with lanterns, a puddle-lit glow
        for (const a of b.alleys) {
          const along = a.x1 - a.x0 > a.z1 - a.z0;
          const len = along ? a.x1 - a.x0 : a.z1 - a.z0;
          for (let s = 6; s < len - 6; s += r.range(9, 15)) {
            const x = along ? a.x0 + s : (a.x0 + a.x1) / 2, z = along ? (a.z0 + a.z1) / 2 : a.z0 + s;
            const side = r.chance(0.5) ? 1 : -1;
            if (r.chance(0.45)) {
              const dx = along ? 0 : side * 1.4, dz = along ? side * 1.4 : 0;
              B.obox(x + dx, 0.75, z + dz, along ? 0.9 : 0.5, 0.6, along ? 0.5 : 0.9, 0);
              this.col.addBox(x + dx - (along ? 0.9 : 0.5), z + dz - (along ? 0.5 : 0.9), x + dx + (along ? 0.9 : 0.5), z + dz + (along ? 0.5 : 0.9), 0, 1.35);
            }
            // cable across the alley with lanterns
            const y = r.range(5, 11), c = r.pick([new THREE.Color(1, 0.3, 0.1), new THREE.Color(1, 0.1, 0.5), new THREE.Color(0.2, 0.9, 1)]);
            const w = along ? a.z1 - a.z0 : a.x1 - a.x0;
            const N = 6;
            for (let q = 0; q < N; q++) {
              const f0 = q / N, f1 = (q + 1) / N, sag = (f: number) => -Math.sin(f * Math.PI) * 0.9;
              const x0 = along ? x : a.x0 + f0 * w, z0 = along ? a.z0 + f0 * w : z, x1 = along ? x : a.x0 + f1 * w, z1 = along ? a.z0 + f1 * w : z;
              B.box(Math.min(x0, x1) - 0.02, y + sag(f0) - 0.02, Math.min(z0, z1) - 0.02, Math.max(x0, x1) + 0.02, y + sag(f0) + 0.02, Math.max(z0, z1) + 0.02);
              if (q > 0) { Gl.set('aCol', c.r, c.g, c.b).set('aP', r.next(), 3); Gl.cyl(x0, z0, 0.16, 0.16, y + sag(f0) - 0.5, y + sag(f0) - 0.15, 6); }
            }
            this.splats.push({ x, z, r: 4, c, k: 0.4 });
          }
        }
      }
      // central plaza: display pad for the car, planters, food court, benches
      const P = L.blocks.find((b) => b.kind === 'plaza');
      if (P) {
        const cs = L.carSpawn;
        Gl.set('aCol', 0.1, 0.9, 1).set('aP', 0.3, 3);
        for (let q = 0; q < 40; q++) {
          const a0 = (q / 40) * TAU, a1 = ((q + 1) / 40) * TAU, R = 4.2;
          Gl.box(cs.x + Math.cos(a0) * R - 0.12, 0.15, cs.z + Math.sin(a0) * R - 0.12, cs.x + Math.cos(a0) * R + 0.12, 0.2, cs.z + Math.sin(a0) * R + 0.12);
          void a1;
        }
        this.splats.push({ x: cs.x, z: cs.z, r: 8, c: new THREE.Color(0.1, 0.8, 1), k: 0.8 });
        for (let q = 0; q < 10; q++) {
          const x = r.range(P.x0 + 10, P.x1 - 10), z = r.range(P.z0 + 10, P.z1 - 10);
          if (Math.hypot(x - cs.x, z - cs.z) < 9 || Math.hypot(x - L.playerSpawn.x, z - L.playerSpawn.z) < 4) continue;
          if (!this.col.free(x, z, 2.2, 0.2, 3)) continue;
          // planter with a neon tree
          B.cyl(x, z, 1.6, 1.5, 0.15, 0.8, 12);
          B.cyl(x, z, 0.15, 0.12, 0.8, 4.2, 6);
          const c = r.pick([new THREE.Color(1, 0.2, 0.7), new THREE.Color(0.2, 0.9, 1), new THREE.Color(0.6, 0.3, 1)]);
          Gl.set('aCol', c.r * 0.5, c.g * 0.5, c.b * 0.5).set('aP', r.next(), 3);
          for (let s = 0; s < 6; s++) { const a = (s / 6) * TAU + r.next(); Gl.cyl(x + Math.cos(a) * 1.0, z + Math.sin(a) * 1.0, 0.45, 0.1, 3.2 + r.next(), 4.8 + r.next() * 1.2, 5); }
          this.col.addCircle(x, z, 1.6, 0, 0.8);
          this.splats.push({ x, z, r: 6, c, k: 0.5 });
        }
        // arcade cabinet row near the tower entrance
        const ax0 = P.x0 + 30, az0 = P.z1 - 12;
        for (let q = 0; q < 3; q++) {
          const x = ax0 + q * 1.6, z = az0;
          B.obox(x, 1.0, z, 0.55, 0.85, 0.45, Math.PI);
          const c = [new THREE.Color(1, 0.1, 0.6), new THREE.Color(0.1, 0.9, 1), new THREE.Color(1, 0.6, 0.1)][q];
          Gl.set('aCol', c.r, c.g, c.b).set('aP', r.next(), 2); Gl.obox(x, 1.35, z - 0.46, 0.42, 0.32, 0.02, Math.PI);
          this.col.addCircle(x, z, 0.6, 0, 1.9);
          this.interactables.push({ x, y: 1.3, z: z - 1.0, kind: 'arcade', label: 'Play NEON RUNNER', id: id++ });
          this.splats.push({ x, z: z - 1.5, r: 3, c, k: 0.5 });
        }
      }
      // park blocks: trees with glowing seed pods, benches, lamps
      for (const b of L.blocks.filter((q) => q.kind === 'park')) {
        for (let q = 0; q < 26; q++) {
          const x = r.range(b.x0 + 8, b.x1 - 8), z = r.range(b.z0 + 8, b.z1 - 8);
          if (!this.col.free(x, z, 2.5, 0.2, 3)) continue;
          B.cyl(x, z, 0.22, 0.16, 0.15, 3.2, 7);
          const hh = r.range(4, 6.5);
          B.cyl(x, z, 0.5, 2.8, 3.0, 3.0 + hh * 0.4, 9, false); B.cyl(x, z, 2.8, 0.2, 3.0 + hh * 0.4, 3.0 + hh, 9);
          const c = r.pick([new THREE.Color(0.2, 1, 0.7), new THREE.Color(1, 0.3, 0.8), new THREE.Color(0.4, 0.6, 1)]);
          Gl.set('aCol', c.r * 0.6, c.g * 0.6, c.b * 0.6).set('aP', r.next(), 3);
          for (let s = 0; s < 5; s++) { const a = r.range(0, TAU), rr = r.range(1, 2.5); Gl.cyl(x + Math.cos(a) * rr, z + Math.sin(a) * rr, 0.12, 0.12, 2.6 + r.next(), 3.0 + r.next(), 5); }
          this.col.addCircle(x, z, 0.3, 0, 3);
          this.splats.push({ x, z, r: 5, c, k: 0.35 });
        }
      }
    }

    private finish(): void {
      for (const [gb, m, name] of [[this.body, this.mats.prop, 'props'], [this.glow, this.mats.neon, 'prop-glow']] as [GeoBuilder, THREE.Material, string][]) {
        if (!gb.count) continue; const g = gb.build(); const mesh = new THREE.Mesh(g, m); mesh.name = name; this.group.add(mesh); this.disposables.push(g);
      }
    }
    dispose(): void { this.disposables.forEach((d) => d.dispose()); this.disposables.length = 0; this.group.clear(); }
  }

  /** soft additive cone under each street lamp (volumetric-style light shaft) */
  export function beamMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: { ...G } as any, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 aCol; varying vec3 vC; varying vec3 vWP; varying vec3 vN; varying float vH;
void main(){ vC = aCol; vH = clamp((position.y - 6.8 + 6.8)/6.8, 0., 1.); vec4 wp = modelMatrix*instanceMatrix*vec4(position,1.); vWP = wp.xyz; vN = normalize(mat3(modelMatrix*instanceMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: GLSL_UNIFORMS + GLSL_NOISE + `varying vec3 vC; varying vec3 vWP; varying vec3 vN; varying float vH;
void main(){ vec3 V = normalize(cameraPosition - vWP); float f = pow(abs(dot(normalize(vN), V)), 2.);
  float d = length(cameraPosition - vWP);
  float rain = .75 + .25*vnoise(vec2(vWP.x*3. + vWP.z*3., vWP.y*1.2 + uTime*12.));
  float a = f * vH * vH * .055 * (1. - uDay) * smoothstep(1., 6., d) * (1. - smoothstep(120., 220., d)) * rain;
  gl_FragColor = vec4(vC * a, 1.); }`
    });
  }
}
