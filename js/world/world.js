// 무대: 조각, 용, 물, 하늘, 장면별 소품을 한데 엮고 그리는 순서를 정한다
import { WebGLRenderer, Scene, PerspectiveCamera, Vector3, Vector4, NoToneMapping, LinearSRGBColorSpace, DepthTexture, UnsignedIntType } from '../lib/three.min.js';
import { Shards } from '../shards/system.js';
import { radius, LEN } from '../shards/anatomy.js';
import { target } from '../core/pass.js';
import { Post } from '../core/post.js';
import { Volume } from '../core/volume.js';
import { U } from '../core/mesh.js';
import { starShape } from '../shapes/stars.js';
import { Body, tube } from './body.js';
import { Spine } from './spine.js';
import { Water } from './water.js';
import { Title } from './title.js';
import { Backdrop, Moon } from './backdrop.js';
import { Orb } from './orb.js';
import { Pond } from './pond.js';
import { Falls } from './falls.js';
import { Storm } from './storm.js';
import { Screen } from './screen.js';
import { Panel } from './panel.js';

const v3 = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);

export class World {
  constructor(canvas, creatures, tier) {
    this.tier = tier; this.time = 0; this.creatures = creatures;
    const r = this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false });
    r.setPixelRatio(1); r.toneMapping = NoToneMapping; r.outputColorSpace = LinearSRGBColorSpace; r.autoClear = false; r.info.autoReset = false;
    const L = this.light = {
      uEye: U(v3()), uMoonDir: U(v3(0, .4, -1).normalize()), uMoonCol: U(v3(1, .96, .88)), uSkyTop: U(v3(.10, .125, .16)), uSkyLow: U(v3(.02, .017, .018)), uRim: U(v3(.75, .86, 1)),
      uFogCol: U(v3(.0055, .0055, .0070)), uFogDen: U(.0055), uHaze: U(1), uKey: U(v3(.62, .66, .72)), uOrb: U(new Vector4(0, 0, 0, 1)), uOrbCol: U(v3(1, .72, .38)), uFlash: U(0), uSkin: U(0), uClipY: U(-1e4), uClipSign: U(1),
    };
    this.scene = new Scene(); this.camera = new PerspectiveCamera(36, 1, .1, 1200);
    this.spine = new Spine();
    this.shards = new Shards(r, tier.shards, L);
    const s = this.shards.sim.u; s.tSpine.value = this.spine.texture; s.uSpine.value = this.spine.info;
    for (const [name, c] of Object.entries(creatures)) this.shards.add(name, c.shards);
    this.shards.add('stars', starShape(creatures.dragon, Math.min(tier.stars ?? 78000, this.shards.count)));
    this.dragon = new Body([tube(radius, LEN), creatures.dragon.core], L, this.spine);
    this.carp = new Body([creatures.carp.core], L, this.spine);
    this.water = new Water(L, { floatLinear: r.extensions.has('OES_texture_float_linear') }); this.title = new Title(L); this.backdrop = new Backdrop(L); this.moon = new Moon(L); this.orb = new Orb(L);
    this.pond = new Pond(L); this.falls = new Falls(L); this.storm = new Storm(L, s); this.screen = new Screen(L); this.panel = new Panel(L);
    this.volume = new Volume(r, L, { steps: tier.cloudSteps ?? 34 });
    this.scene.add(this.backdrop.mesh, this.moon.halo, this.moon.mesh, this.title.group, this.pond.group, this.falls.group, this.storm.group, this.storm.bolt, this.screen.group, this.panel.mesh, this.dragon.mesh, this.carp.mesh, this.shards.mesh, this.water.mesh, this.orb.group);
    this.post = new Post(); this.goal = v3(0, 2, 6); this.orbLight = 1; this.orbShow = 1; this.reflect = 1; this.share = this.flowing = 1;
    this.clocks = [this.dragon.u, this.carp.u, this.water.u, this.title.u, this.backdrop.u, this.moon.u, this.orb.u, this.pond.u, this.falls.u, this.storm.u, this.screen.shared, this.panel.u, this.volume.common, this.post.final.u];
  }
  // 첫 화면에 쓰는 셰이더와 그 뒤에 구워도 되는 셰이더
  async bake(first) {
    const r = this.renderer, c = this.camera, p = this.post, go = (m, k = c) => r.compileAsync(m, k);
    if (first) return Promise.all([this.shards.sim, this.water.pass, p.down, p.up, p.final].map(q => go(q.mesh, q.camera)).concat([this.shards.mesh, this.backdrop.mesh, this.moon.halo, this.moon.mesh, this.title.group, this.dragon.mesh, this.water.mesh, this.orb.group].map(m => go(m))));
    const s = this.shards; s.sim.mesh.material = s.long; const long = go(s.sim.mesh, s.sim.camera); s.sim.mesh.material = s.short;
    await Promise.all([long.then(() => { s.sim.mesh.material = s.long; }), ...[...this.volume.passes()].map(q => go(q.mesh, q.camera)), ...[this.pond, this.falls, this.storm, this.screen].map(q => go(q.group)), go(this.storm.bolt), go(this.carp.mesh), go(this.panel.mesh)]);
  }
  resize(w, h, scale) {
    const W = Math.max(2, Math.round(w * scale)), H = Math.max(2, Math.round(h * scale)); this.width = W; this.height = H;
    this.renderer.setSize(W, H, false); this.hdr?.depthTexture.dispose(); this.hdr?.dispose();
    this.hdr = target(W, H, { depthBuffer: true, samples: this.tier.msaa, depthTexture: new DepthTexture(W, H, UnsignedIntType) });
    this.post.resize(W, H); this.volume.resize(W, H, this.tier.volume ?? .5); this.water.resize(W * this.tier.mirror, H * this.tier.mirror); this.water.u.uRes.value.set(W, H);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.title.layout(w / h, -5); this.screen.layout(w / h);
  }
  // 용이 수면(또는 구름 윗면)을 스칠 때 파문을 일으킨다
  touchWater(level = this.water.level, strength = 1, reach = 1.1) {
    const p = this.spine.data, k = this.spine.info.x, size = this.shards.sim.u.uWagA.value.w, len = LEN * size;
    for (let i = 0; i < k; i += 6) { const s = i * this.spine.gap; if (s > len) break; const d = Math.abs(p[i * 4 + 1] - level), r = radius(s / size) * size * reach; if (d < r) this.water.drop(p[i * 4], p[i * 4 + 2], r, -.05 * strength * (1 - d / r)); }
  }
  step(dt) {
    this.time += dt; const s = this.shards.sim.u;
    if (this.remote) this.goal.fromArray(this.remoteGoal); this.spine.update(dt, this.goal, this.swim); if (this.remote) { this.spine.data.set(this.remote); this.spine.texture.needsUpdate = true; }   // 이어진 창에서는 첫 용의 몸만 받아 온다
    if (this.cloudTop != null) this.touchWater(this.cloudTop, .9, 2.2); else if (this.water.mesh.visible) this.touchWater();
    this.water.step(this.renderer, dt);
    s.uWater.value = this.water.level; s.tRipple.value = this.water.ripple; s.uRipple.value = this.water.map; s.uPearl.value.copy(this.goal); s.uMoonAt.value.set(this.moon.mesh.position.x, this.moon.mesh.position.y, this.moon.mesh.position.z, this.moon.mesh.scale.x / 2);
    this.shards.step(dt, this.time);
    this.flowing += (this.share - this.flowing) * Math.min(1, dt * 1.6); this.shards.sift(this.flowing);
    for (const u of this.clocks) u.uTime.value = this.time;
  }
  draw(out = null) {
    const { renderer: r, light: L, camera: c, shards, water } = this;
    c.updateMatrixWorld(); r.info.reset();
    this.orb.u.uAt.value.copy(this.goal); L.uOrb.value.set(this.goal.x, this.goal.y, this.goal.z, this.orbLight); this.orb.u.uShow.value = this.orbShow; this.orb.group.visible = this.orbShow > .01;
    this.backdrop.u.uPoint.value.copy(this.goal).sub(c.position).normalize();
    shards.material.uniforms.uPixel.value = 2 * Math.tan(c.fov * Math.PI / 360) / (this.height * (this.zoom ?? 1));
    water.u.uLevel.value = water.level;
    if (water.mesh.visible && c.position.y > water.level && this.reflect > 0) {
      const m = water.reflectCamera(c), n = shards.mesh.geometry.instanceCount, hidden = [water.mesh, this.falls.group, this.storm.group].map(o => [o, o.visible]);
      water.mesh.visible = false; if (this.reflect < 1) hidden.forEach(([o]) => { o.visible = false; });
      L.uClipY.value = water.level - .02; L.uEye.value.set(c.position.x, 2 * water.level - c.position.y, c.position.z);
      shards.mesh.geometry.instanceCount = Math.min(n, this.tier.mirrorShards ?? n);
      r.setRenderTarget(water.mirror); r.clear(); r.render(this.scene, m);
      shards.mesh.geometry.instanceCount = n; hidden.forEach(([o, v]) => { o.visible = v; }); L.uClipY.value = -1e4;
    }
    L.uEye.value.copy(c.position);
    r.setRenderTarget(this.hdr); r.clear(); r.render(this.scene, c);
    this.volume.ripple = water.ripple; if (this.volume.cloudPass) { this.volume.cloudPass.u.tRipple.value = water.ripple; this.volume.cloudPass.u.uRipple.value = water.map; }
    this.post.render(r, this.volume.render(this.hdr, c, this.time), out);
  }
}
