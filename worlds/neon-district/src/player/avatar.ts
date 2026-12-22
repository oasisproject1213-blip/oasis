/* The player's body for third-person views: hooded long coat with a lit hem and
   collar, glowing visor, LED-strip backpack, procedural walk / run / idle animation.
   Rounded parts (tapered cylinders and spheres) so it reads as a person, not boxes. */
namespace ND {
  export class Avatar {
    readonly root = new THREE.Group();
    private legs: THREE.Group[] = []; private shins: THREE.Group[] = []; private arms: THREE.Group[] = []; private torso = new THREE.Group(); private tails = new THREE.Group();
    private disposables: { dispose(): void }[] = [];
    constructor() {
      const k = <T extends { dispose(): void }>(x: T) => { this.disposables.push(x); return x; };
      const coat = k(new THREE.MeshStandardMaterial({ color: 0x15171f, roughness: 0.42, metalness: 0.25 }));
      const lining = k(new THREE.MeshStandardMaterial({ color: 0x3a0f2a, roughness: 0.6 }));
      const pants = k(new THREE.MeshStandardMaterial({ color: 0x0d0e12, roughness: 0.75 }));
      const boot = k(new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: 0.35, metalness: 0.4 }));
      const skin = k(new THREE.MeshStandardMaterial({ color: 0x8a5e48, roughness: 0.55 }));
      const glow = k(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 2.4, 3.0) }));
      const glow2 = k(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 0.3, 2.0) }));
      const cyl = (rt: number, rb: number, h: number, m: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number, seg = 12) => {
        const me = new THREE.Mesh(k(new THREE.CylinderGeometry(rt, rb, h, seg)), m); me.position.set(x, y, z); parent.add(me); return me;
      };
      const ball = (r: number, m: THREE.Material, parent: THREE.Object3D, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
        const me = new THREE.Mesh(k(new THREE.SphereGeometry(r, 16, 12)), m); me.position.set(x, y, z); me.scale.set(sx, sy, sz); parent.add(me); return me;
      };
      // legs: thigh group at the hip, shin group at the knee
      for (const s of [-1, 1]) {
        const hip = new THREE.Group(); hip.position.set(s * 0.1, 0.92, 0);
        cyl(0.075, 0.06, 0.46, pants, hip, 0, -0.23, 0);
        const knee = new THREE.Group(); knee.position.set(0, -0.46, 0); hip.add(knee);
        cyl(0.058, 0.048, 0.42, pants, knee, 0, -0.21, 0);
        const b = ball(0.07, boot, knee, 0, -0.44, 0.04, 1, 0.65, 1.7);
        b.castShadow = false;
        this.root.add(hip); this.legs.push(hip); this.shins.push(knee);
      }
      this.torso.position.y = 0.92; this.root.add(this.torso);
      // chest + shoulders
      const chest = cyl(0.19, 0.16, 0.56, coat, this.torso, 0, 0.3, 0, 16); chest.scale.set(1, 1, 0.68);
      ball(0.2, coat, this.torso, 0, 0.56, 0, 1.05, 0.45, 0.68);
      // collar glow
      const collar = new THREE.Mesh(k(new THREE.TorusGeometry(0.115, 0.012, 6, 24)), glow); collar.rotation.x = Math.PI / 2; collar.position.set(0, 0.66, 0.01); this.torso.add(collar);
      // long coat tails: open at the front, lined in magenta, lit hem
      this.torso.add(this.tails);
      const tail = cyl(0.18, 0.27, 0.62, coat, this.tails, 0, -0.27, -0.01, 18); tail.scale.set(1, 1, 0.75);
      const lin = cyl(0.17, 0.26, 0.6, lining, this.tails, 0, -0.27, 0.02, 18); lin.scale.set(0.92, 1, 0.7);
      const hem = new THREE.Mesh(k(new THREE.TorusGeometry(0.26, 0.01, 4, 32)), glow); hem.rotation.x = Math.PI / 2; hem.scale.set(1, 0.75, 1); hem.position.y = -0.58; this.tails.add(hem);
      // head, hood and visor
      ball(0.05, skin, this.torso, 0, 0.7, 0.01, 1, 1.2, 1);
      ball(0.1, skin, this.torso, 0, 0.8, 0.02, 0.92, 1.1, 1);
      ball(0.13, coat, this.torso, 0, 0.83, -0.03, 1, 1.05, 1.05);
      const visor = new THREE.Mesh(k(new THREE.BoxGeometry(0.17, 0.028, 0.03)), glow2); visor.position.set(0, 0.82, 0.105); this.torso.add(visor);
      // backpack with LED strips
      const pack = new THREE.Mesh(k(new THREE.BoxGeometry(0.28, 0.34, 0.12)), pants); pack.position.set(0, 0.34, -0.17); this.torso.add(pack);
      for (const s of [-1, 1]) { const st = new THREE.Mesh(k(new THREE.BoxGeometry(0.016, 0.28, 0.016)), glow); st.position.set(s * 0.1, 0.34, -0.235); this.torso.add(st); }
      // arms: shoulder pivot, sleeve, glove
      for (const s of [-1, 1]) {
        const g = new THREE.Group(); g.position.set(s * 0.22, 0.56, 0);
        cyl(0.058, 0.05, 0.32, coat, g, 0, -0.16, 0);
        cyl(0.05, 0.045, 0.3, coat, g, 0, -0.46, 0.02);
        cyl(0.052, 0.052, 0.025, glow, g, 0, -0.6, 0.02);
        ball(0.045, skin, g, 0, -0.66, 0.03, 0.9, 1.2, 1);
        this.torso.add(g); this.arms.push(g);
      }
    }
    animate(x: number, y: number, z: number, yaw: number, speed: number, phase: number, onGround: boolean): void {
      this.root.position.set(x, y, z); this.root.rotation.y = yaw;
      const run = clamp(speed / 7, 0, 1), sw = Math.min(1, speed / 2) * (0.55 + run * 0.35);
      const a = Math.sin(phase), b = Math.sin(phase + Math.PI / 2);
      this.legs[0].rotation.x = a * sw; this.legs[1].rotation.x = -a * sw;
      this.shins[0].rotation.x = Math.max(0, -b) * sw * 1.1; this.shins[1].rotation.x = Math.max(0, b) * sw * 1.1;
      this.arms[0].rotation.x = -a * sw * 0.8; this.arms[1].rotation.x = a * sw * 0.8;
      this.arms[0].rotation.z = -0.08; this.arms[1].rotation.z = 0.08;
      this.torso.rotation.x = run * 0.16; this.torso.position.y = 0.92 + Math.abs(Math.cos(phase)) * 0.035 * sw;
      // coat tails swing behind when running
      this.tails.rotation.x = -run * 0.35 - Math.abs(a) * 0.08 * sw;
      if (!onGround) { this.legs[0].rotation.x = 0.6; this.shins[0].rotation.x = 0.9; this.legs[1].rotation.x = -0.2; this.shins[1].rotation.x = 0.3; this.arms[0].rotation.x = -0.9; this.arms[1].rotation.x = -0.9; this.tails.rotation.x = -0.5; }
    }
    dispose(): void { this.disposables.forEach((d) => d.dispose()); }
  }
}
