/* One generated city: layout, collision, buildings, signage, streets, highway, rail
   and the baked street lightmap. Everything it creates is disposed on regeneration. */
namespace ND {
  export interface CityParams extends LayoutParams {}
  export interface CityMats {
    facade: THREE.ShaderMaterial; neon: THREE.ShaderMaterial; blink: THREE.ShaderMaterial; prop: THREE.Material; car: THREE.Material;
    sign: THREE.ShaderMaterial; screen: THREE.ShaderMaterial; beam: THREE.ShaderMaterial;
  }
  export class City {
    readonly group = new THREE.Group();
    readonly layout: Layout; readonly col = new CollisionWorld();
    buildings!: CityBuildings; signs!: CitySigns; streets!: Streets; highway!: Highway; rail!: Rail;
    private ground: THREE.ShaderMaterial[] = [];
    private lmTex: THREE.CanvasTexture | null = null;
    constructor(p: CityParams, private mats: CityMats, private atlas: SignAtlas) { this.layout = new Layout(p); }

    async build(step: (k: number, label: string) => Promise<void>): Promise<void> {
      const L = this.layout, m = this.mats;
      await step(0.12, 'Laying out streets and blocks');
      this.ground = [groundMaterial(GroundMode.Road, L), groundMaterial(GroundMode.Sidewalk, L), groundMaterial(GroundMode.Deck, L), groundMaterial(GroundMode.Plaza, L)];
      await step(0.25, 'Raising towers');
      this.buildings = new CityBuildings(L, this.col, { facade: m.facade, neon: m.neon, blink: m.blink, prop: m.prop });
      this.buildings.generate();
      this.group.add(this.buildings.group);
      await step(0.45, 'Wiring neon and holograms');
      this.signs = new CitySigns(L, this.buildings, this.atlas, { sign: m.sign, screen: m.screen, prop: m.prop });
      this.signs.generate();
      this.group.add(this.signs.group);
      await step(0.58, 'Street lamps, signals and street life');
      this.streets = new Streets(L, this.col, { road: this.ground[0], walk: this.ground[1], plaza: this.ground[3], prop: m.prop, neon: m.neon, blink: m.blink, beam: m.beam });
      this.streets.generate();
      this.group.add(this.streets.group);
      await step(0.7, 'Elevated highway and rail');
      this.highway = new Highway(L, this.col, { deck: this.ground[2], prop: m.prop, neon: m.neon });
      this.highway.generate(); this.col.providers.push(this.highway);
      this.group.add(this.highway.group);
      this.rail = new Rail(L, this.col, { prop: m.prop, neon: m.neon, car: m.car });
      this.rail.generate(); this.group.add(this.rail.group);
      await step(0.8, 'Baking street light');
      this.bakeLightmap();
    }

    /** top-down light from every lamp, shopfront, sign and screen */
    private bakeLightmap(): void {
      const L = this.layout, pad = 90;
      const x0 = L.minX - pad, z0 = L.minZ - pad, W = L.maxX - L.minX + pad * 2, D = L.maxZ - L.minZ + pad * 2, S = 1024;
      const c = document.createElement('canvas'); c.width = c.height = S;
      const g = c.getContext('2d')!;
      g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
      g.globalCompositeOperation = 'lighter';
      const splat = (s: Splat) => {
        const px = ((s.x - x0) / W) * S, py = ((s.z - z0) / D) * S, pr = (s.r / W) * S;
        const grd = g.createRadialGradient(px, py, 0, px, py, pr);
        const k = clamp(s.k, 0, 1), col = (a: number) => `rgba(${Math.round(s.c.r * 255)},${Math.round(s.c.g * 255)},${Math.round(s.c.b * 255)},${a})`;
        grd.addColorStop(0, col(k * 0.55)); grd.addColorStop(0.4, col(k * 0.28)); grd.addColorStop(1, col(0));
        g.fillStyle = grd; g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      };
      for (const s of this.streets.splats) splat(s);
      for (const s of this.buildings.splats) splat(s);
      for (const s of this.signs.splats) splat(s);
      if (this.lmTex) this.lmTex.dispose();
      this.lmTex = new THREE.CanvasTexture(c);
      this.lmTex.flipY = false; this.lmTex.minFilter = THREE.LinearFilter; this.lmTex.magFilter = THREE.LinearFilter; this.lmTex.generateMipmaps = false;
      G.uLightMap.value = this.lmTex;
      G.uLMRect.value.set(x0, z0, W, D);
    }

    update(dt: number, t: number): void { this.signs.update(t); this.rail.update(dt); }

    dispose(): void {
      this.buildings?.dispose(); this.signs?.dispose(); this.streets?.dispose(); this.highway?.dispose(); this.rail?.dispose();
      this.ground.forEach((g) => g.dispose());
      if (this.lmTex) this.lmTex.dispose();
      this.col.clear(); this.group.clear();
    }
  }
}
