// 기기에 맞는 조각 수와 해상도를 고르고, 달리는 동안 해상도를 조절해 움직임을 매끄럽게 지킨다.
// 화면이 낼 수 있는 가장 짧은 간격(beat)은 스스로 알아낸다
export const TIERS = {
  low: { name: 'low', shards: 320, stars: 44000, msaa: 0, mirror: .30, mirrorShards: 40000, cloudSteps: 18, volume: .34, art: .55, cap: 1.35, start: 1, floor: .5 },
  mid: { name: 'mid', shards: 384, stars: 60000, msaa: 2, mirror: .38, mirrorShards: 70000, cloudSteps: 24, volume: .40, art: .8, cap: 1.6, start: 1.15, floor: .55 },
  high: { name: 'high', shards: 512, stars: 78000, msaa: 4, mirror: .5, mirrorShards: 130000, cloudSteps: 34, volume: .5, art: 1, cap: 1.5, floor: .55 },
};

// 조각의 자리는 실수 텍스처 석 장에 한꺼번에 적는다. 된다고만 하고 못 그리는 기기가 있어 직접 붙여 본다
export function canPaint(gl) {
  if (!gl.getExtension('EXT_color_buffer_float')) return false; gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
  [gl.RGBA32F, gl.RGBA32F, gl.RGBA16F].forEach((kind, i) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, kind, 4, 4); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); });
  return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
}

export function pick(gl, asked) {
  if (TIERS[asked]) return TIERS[asked];
  const touch = matchMedia('(pointer: coarse)').matches, small = Math.min(screen.width, screen.height) < 900, mem = navigator.deviceMemory ?? 8, cores = navigator.hardwareConcurrency ?? 8;
  const info = gl.getExtension('WEBGL_debug_renderer_info'), name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  if (/swiftshader|llvmpipe|basic render|software/i.test(name)) return TIERS.low;
  if (touch && small) return /Apple GPU|Adreno \(TM\) [78]\d\d|Mali-G[67]1\d|Immortalis|Xclipse/i.test(name) && mem >= 6 ? TIERS.mid : TIERS.low;
  return mem <= 4 || cores <= 4 || (/Intel/i.test(name) && !/Arc/i.test(name)) || /Radeon(\(TM\))? Graphics/i.test(name) ? TIERS.mid : TIERS.high;
}

// 용 둘레에 흐르는 조각을 얼마나 남길지
const FLOW = [1, .45, .15];

export class Pace {
  constructor(tier, apply, thin = () => {}) { this.t = tier; this.apply = apply; this.thin = thin; this.less = 0; this.scale = Math.min(devicePixelRatio || 1, tier.cap, tier.start ?? 9); this.ms = 14; this.beat = 16.7; this.wait = 2.5; this.roof = 9; this.rest = 0; this.fails = 0; this.fall = null; this.up = null; this.sure = false; }
  // 기준 화면보다 넓은 창에서는 처음부터 해상도를 낮춘다
  fit(w, h) { const most = this.t.name === 'high' ? 2.6e6 : this.t.name === 'mid' ? 1.7e6 : 1.0e6; this.max = Math.min(devicePixelRatio || 1, this.t.cap, Math.sqrt(most / (w * h))); this.min = Math.min(this.max, this.t.floor); this.scale = Math.min(this.max, Math.max(this.min, this.scale)); this.beat = Math.max(this.beat, 16.7); return this.scale; }
  tick(ms) {
    if (ms > 250) return; const m = Math.min(ms, this.ms * 2 + 4); this.ms += (m - this.ms) * Math.min(.5, m / 260); if ((this.rest -= ms / 1000) < 0) this.roof = 9; if ((this.wait -= ms / 1000) > 0) return;
    if (this.ms < this.beat) this.beat = Math.max(4, this.ms);
    if (this.ms > Math.max(21.5, this.beat * 1.25)) {
      if (!this.sure) { this.sure = true; this.wait = .4; return; } this.sure = false; // 한 번 튄 것인지 다시 본다
      if (this.up) { // 올리자마자 느려졌으면 한동안 그 위로 가지 않는다
        const { scale, less } = this.up; this.up = null; this.rest = this.fails = Math.min(480, this.fails * 2 || 30); if (less) return this.#sift(less, 2); this.roof = scale;
      }
      this.fall ??= { scale: this.scale, less: this.less, ms: this.ms }; if (this.scale > this.min + .01) return this.#set(this.scale * (this.ms > 32 ? .74 : .86), 1.6);
      // 약한 기기에서는 화소보다 조각 수가 짐일 때가 많다. 용은 그대로 두고 둘레에 흐르는 조각을 걷어 본다
      if (!this.fall.vain && this.less < FLOW.length - 1) { this.fall.bare ??= this.ms; return this.#sift(this.less + 1, 2); }
      // 다 덜어도 나아지지 않았다면 그림 탓이 아니다(30Hz 절전 화면 등). 되돌려 놓고 이 간격을 기준으로 삼는다
      const { scale, less, ms, bare, vain } = this.fall; if (this.ms > ms * .85) { this.beat = this.ms; this.fall = null; this.#sift(less, 6); this.#set(scale, 6); }
      else if (!vain && this.ms > bare * .9) { this.fall.vain = true; this.#sift(less, 6); } return; // 조각을 걷은 보람이 없으면 조각만 돌려놓는다
    }
    this.sure = false; this.fall = this.up = null; if (this.ms < Math.max(12.5, this.beat * 1.12) && this.scale < Math.min(this.max, this.roof) - .01) { this.up = { scale: this.scale }; this.#set(Math.min(this.scale * 1.14, this.roof), 1.8); }
    else if (this.less && this.rest < 0 && this.ms < Math.max(12.5, this.beat * 1.12) && this.scale > this.max - .01) { this.up = { less: this.less }; this.#sift(this.less - 1, 3); }
  }
  #sift(less, wait) { this.wait = wait; if (less === this.less) return; this.less = less; this.thin(FLOW[less]); }
  #set(s, wait) { this.wait = wait; s = Math.min(this.max, Math.max(this.min, s)); if (s === this.scale) return; this.scale = s; this.apply(s); }
}
