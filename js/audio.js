// 용오름의 소리. 표본 하나 없이 전부 계산해서 만든다. start()를 부르기 전에는 아무 일도 하지 않는다.
import { Score, arirang } from './audio/score.js';
import { STRING_HZ } from './audio/strings.js';
import { clamp, lut, mix } from './audio/dsp.js';

const near = (name) => new URL(`./audio/${name}`, import.meta.url);

// 장면에 깔리는 소리의 크기: [진행도, 크기, ...]
const BEDS = {
  drone: [0, 0.9, 0.8, 0.5, 1.5, 0.35, 2.4, 0.25, 2.9, 0, 6.5, 0, 7, 0.5],
  stream: [0, 0.5, 0.45, 0.5, 0.8, 0, 6.5, 0, 7, 0.55],
  under: [0.35, 0, 0.8, 0.58, 1.35, 0.58, 1.75, 0],
  falls: [1.3, 0, 1.75, 0.4, 2, 0.55, 2.45, 0.55, 2.9, 0.12, 3.2, 0],
  gale: [2.3, 0, 2.7, 0.55, 3, 0.8, 3.5, 0.45, 3.85, 0],
  rain: [2.45, 0, 2.85, 0.6, 3.1, 0.75, 3.45, 0.5, 3.75, 0],
  spout: [2.55, 0, 2.95, 0.9, 3.4, 0.8, 3.7, 0],
  breeze: [3.4, 0, 3.8, 0.4, 4.3, 0.38, 4.8, 0.2, 5.5, 0.14, 6, 0.2, 6.6, 0.1, 7, 0.08],
  cloud: [3.35, 0, 3.8, 0.72, 4.4, 0.7, 5, 0.48, 5.5, 0.34, 5.9, 0],
  stars: [5.45, 0, 5.9, 1.05, 6.4, 0.9, 7, 0.4],
};
const GUSTY = new Set(['stream', 'under', 'gale', 'spout', 'breeze']);
// 울림의 양, 잔향 시간(초), 벽에서 바로 튀어 오는 소리의 양
const WET = [0, 0.55, 1, 0.44, 2, 0.34, 3, 0.27, 3.6, 0.36, 4, 0.55, 5, 0.46, 5.5, 0.5, 6, 0.85, 6.6, 0.45, 7, 0.36];
const DECAY = [0, 3.6, 1, 2.7, 2, 1.9, 3, 1.8, 3.5, 2.6, 4, 4.8, 4.8, 2.5, 5.3, 2.5, 6, 6.5, 6.6, 3, 7, 2.1];
const EARLY = [0, 0.2, 1.4, 0.2, 2, 0.32, 3.4, 0.32, 4, 0.08, 4.8, 0.3, 5.4, 0.3, 6, 0.04, 6.6, 0.26, 7, 0.32];
const POND = [0.35, 0, 0.75, 0.52, 1.3, 0.52, 1.7, 0]; // 못 속에서는 모든 소리가 물에 잠긴다

// 소리마다 처음 필요한 장면. 지금 장면에 가까운 것부터 그린다.
const FIRST = {
  drone: 0, stream: 0, jingSoft: 0, drop: 0, under: 1, bubbles: 1, kung: 2, deok: 2, tta: 2, falls: 2, splash: 2, buk: 3, jingHard: 3, gale: 3,
  rain: 3, spout: 3, crack: 3, rumble: 3, roar: 3, burst: 3, breeze: 4, cloud: 4, shimmer: 4, bak: 5, stone: 5, bronze: 5, stars: 6, heart: 6,
};
// 손님이 뜯은 줄의 농현. 떠는음인 솔(4, 8번째)은 깊게, 본청 도는 곧게 둔다.
const LIFE = [0.2, 0.3, 0.45, 0.25, 0.08, 0.3, 0.3, 0.8, 0.3, 0.08, 0.3, 0.25];

// 값이 달라졌을 때만 새로 건다. 같은 자동화를 거듭 걸면 노드가 표본마다 계수를 다시 구하느라 CPU를 태운다.
const goals = new WeakMap();
const target = (param, value, now, tau) => {
  if (goals.get(param) === value) return;
  goals.set(param, value);
  param.cancelScheduledValues(now);
  param.setTargetAtTime(value, now, tau);
};

export class Sound {
  #ctx = null;
  #own;            // 오프라인 검사에서는 남의 컨텍스트를 받아 쓴다
  #on = false;
  #boot = null;
  #status = '';
  #nodes = null;
  #score = null;
  #buffers = new Map();
  #beds = new Map();
  #shots = new Set();
  #tension = null;
  #p = 0;
  #pull = 0;
  #muffle = 0;
  #tuned = -1;
  #ducked = 0;
  #capture = null;
  #bins = null;
  #wave = null;
  levels = { low: 0, mid: 0, high: 0, rms: 0 };

  constructor({ context = null } = {}) {
    this.#ctx = context;
    this.#own = !context;
    // 모든 소리가 준비되면 풀리는 약속
    this.ready = new Promise((done) => { this.#done = done; });
  }
  #done;

  get on() { return this.#on; }
  // 화면에 그대로 보여 줄 수 있는 한 줄. 문제가 없으면 빈 문자열.
  get status() { return this.#status; }

  async start() {
    if (this.#on) return true;
    this.#on = true;
    try {
      this.#boot ??= this.#build();
      if (this.#own) this.#ctx.resume().catch(() => {}); // 손짓 안에서 바로 불러야 허락된다
      this.#status = this.#nodes ? '' : '소리를 준비하는 중입니다';
      await this.#boot;
      if (!this.#on) return false;
      this.#status = '';
      target(this.#nodes.fade.gain, 1, this.#ctx.currentTime, 0.5);
      return true;
    } catch (error) {
      console.warn('소리를 시작하지 못했습니다.', error);
      const able = this.#ctx?.audioWorklet;
      if (this.#own && !this.#nodes) { this.#ctx?.close().catch(() => {}); this.#ctx = null; } // 다음에 누르면 처음부터 다시 받는다
      this.#on = false;
      this.#boot = null;
      this.#status = able ? '소리를 불러오지 못했습니다. 연결을 확인하고 다시 눌러 주세요.' : '이 브라우저에서는 소리를 낼 수 없습니다';
      return false;
    }
  }

  stop() {
    if (!this.#on) return;
    this.#on = false;
    this.#status = '';
    if (!this.#nodes) return;
    this.stopArirang();
    target(this.#nodes.fade.gain, 0, this.#ctx.currentTime, 0.12);
    setTimeout(() => {
      if (this.#on) return;
      this.#hush(0, 0.05);
      this.#hush(1, 0.05);
      for (const shot of this.#shots) shot.src.stop();
      for (const name of [...this.#beds.keys()]) this.#dropBed(name);
      this.#dropTension();
      if (this.#own) this.#ctx.suspend();
    }, 700);
  }

  // ---- 매 프레임 ----

  setProgress(p) { this.#p = clamp(+p || 0, 0, 7); }
  setTension(x) { this.#pull = clamp(+x || 0); }
  setMuffle(x) { this.#muffle = clamp(+x || 0); }

  update() {
    if (!this.#nodes || (!this.#on && this.levels.rms === 0)) return;
    const now = this.#ctx.currentTime;
    if (this.#on) {
      this.#score.p = this.#p;
      this.#score.advance(now);
      if (now - this.#tuned > 0.06 || now < this.#tuned) this.#tune(now);
    }
    this.#meter();
  }

  // ---- 손님의 연주와 사건 ----

  pluck(i, velocity = 0.7, bend = 0) {
    i = clamp(Math.round(i) || 0, 0, 11);
    if (this.#live) {
      this.#score.guest = this.#ctx.currentTime;
      this.#pluck(0, i, {
        v: clamp(velocity, 0.05, 1),
        nail: velocity > 0.85 ? 0.6 : 0,
        curve: bend ? [0, 0, 0.09, 0, 0.09 + 0.05 * Math.min(4, Math.abs(bend)) + 0.06, bend] : null,
        vib: { rate: 3.4, depth: LIFE[i], delay: 0.42, rise: 0.7, until: 4 },
      }, true);
    }
    return STRING_HZ[i] * 2 ** (bend / 12);
  }

  bell(i, velocity = 0.6) {
    i = clamp(Math.round(i) || 0, 0, 11);
    if (this.#live) this.#bell('stone', i, 0, 0.5 * clamp(velocity) ** 1.4, false);
    return STRING_HZ[i] * 2;
  }

  gong(strength = 1) {
    const s = clamp(strength);
    this.#hit('jingSoft', 0, 0.5 * s * (1.2 - 0.6 * s), { pan: 0.15 });
    this.#hit('jingHard', 0, 0.55 * s * s, { pan: 0.15 });
  }

  // 멀수록 늦게, 낮게, 둥글게 들린다.
  thunder(strength = 1, distance = 0.3) {
    if (!this.#live) return;
    const s = clamp(strength), d = clamp(distance);
    const at = this.#ctx.currentTime + d * 1.2;
    const k = Math.random() < 0.5 ? 0 : 1;
    const pan = (Math.random() - 0.5) * 0.9;
    const rate = mix(0.88, 1.1, Math.random());
    this.#hit('crack' + k, at, 0.85 * s * (1 - d) ** 2, { pan, rate, bus: 'fx', cut: mix(9000, 700, d ** 0.6) });
    this.#hit('rumble' + k, at + 0.02, 0.8 * s * (1 - 0.55 * d), { pan: pan * 0.5, rate, bus: 'fx', cut: mix(900, 220, d) });
    this.#duck(0.35 * s * (1 - d), 0.5);
  }

  splash(strength = 1) {
    const s = clamp(strength);
    this.#hit(`splash${Math.random() < 0.5 ? 0 : 1}`, 0, 0.55 * s, { bus: 'fx', rate: mix(1.25, 0.88, s) * mix(0.95, 1.05, Math.random()), pan: (Math.random() - 0.5) * 0.5, cut: mix(2500, 14000, s) });
  }

  burst(strength = 1) {
    const s = clamp(strength);
    this.#hit(`burst${Math.random() < 0.5 ? 0 : 1}`, 0, 0.62 * s, { bus: 'fx', rate: mix(1.06, 0.97, s), cut: mix(5000, 16000, s) });
    this.#duck(0.2 * s, 0.3);
  }

  shimmer(strength = 1) {
    this.#hit('shimmer' + Math.floor(Math.random() * 3), 0, 0.3 * clamp(strength), { bus: 'fx', rate: mix(0.96, 1.04, Math.random()), pan: (Math.random() - 0.5) * 0.4 });
  }

  roar() {
    const rate = mix(0.96, 1.03, Math.random());
    this.#hit('roar', 0, 0.75, { bus: 'fx', rate });
    this.#hit('roar', 0.02 + (this.#ctx?.currentTime ?? 0), 0.35, { bus: 'far', rate }); // 산 너머까지 울린다
    this.#duck(0.45, 2.6);
  }

  playArirang() {
    if (!this.#live) return [];
    this.stopArirang();
    const now = this.#ctx.currentTime;
    const score = this.#score;
    const lead = 0.15;
    this.#hush(0, 0.5);
    score.song = arirang();
    score.scene = null;
    score.t = now + lead;
    const list = score.song.notes.map(({ t, s, dur }) => ({ t: t + lead + (this.#ctx.outputLatency || 0), string: s, dur }));
    score.advance(now);
    return list;
  }

  stopArirang() {
    if (!this.#score?.song) return;
    this.#score.song = null;
    this.#hush(1, 0.35);
    for (const shot of this.#shots) if (shot.song) shot.src.stop();
  }

  // 녹화용 출력. 소리를 켜기 전에는 null.
  get stream() {
    if (!this.#nodes) return null;
    if (!this.#capture) {
      this.#capture = new MediaStreamAudioDestinationNode(this.#ctx);
      this.#nodes.limiter.connect(this.#capture);
    }
    return this.#capture.stream;
  }

  // ---- 안쪽 ----

  get #live() { return this.#on && this.#nodes !== null; }

  async #build() {
    if (this.#own) {
      this.#ctx = new AudioContext({ latencyHint: 'interactive' });
      if (this.#ctx.sampleRate > 50000) { // 고해상도 출력 장치에서 계산량이 몇 배로 뛰는 것을 막는다
        this.#ctx.close();
        this.#ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48000 });
      }
      this.#ctx.resume().catch(() => {});
    }
    const ctx = this.#ctx;
    const order = (name) => Math.abs((FIRST[name.replace(/\d+$/, '')] ?? -9) - Math.max(0, this.#p));
    const draw = this.#painter();
    const [body] = await Promise.all([draw('body'), ctx.audioWorklet.addModule(near('worklet.js'))]).catch((error) => { draw.end(); throw error; });
    this.#wire(body);
    this.#watch();
    (async () => {
      const { NAMES } = await import('./audio/render.js');
      const left = new Set(NAMES.filter((n) => n !== 'body'));
      while (left.size) {
        const name = [...left].sort((a, b) => order(a) - order(b))[0];
        left.delete(name);
        this.#buffers.set(name, await draw(name));
      }
      draw.end();
      this.#done();
    })().catch((error) => console.warn('소리 일부를 만들지 못했습니다.', error));
  }

  // 소리를 그려 AudioBuffer로 돌려주는 함수. 워커가 안 되면 이 스레드에서 쉬엄쉬엄 그린다.
  #painter() {
    const { sampleRate } = this.#ctx;
    const waiting = new Map();
    const dress = ({ channels, rate }) => {
      const buffer = new AudioBuffer({ numberOfChannels: channels.length, length: channels[0].length, sampleRate: rate });
      channels.forEach((c, i) => buffer.copyToChannel(c, i));
      return buffer;
    };
    const local = async (name) => {
      const { render } = await import('./audio/render.js');
      await new Promise((go) => setTimeout(go, 12));
      return render(name, sampleRate);
    };
    let worker = null;
    try {
      worker = new Worker(near('render-worker.js'), { type: 'module' });
      worker.onmessage = ({ data }) => { waiting.get(data.name)[0](data); waiting.delete(data.name); };
      worker.onerror = () => { worker = null; for (const [name, [done, fail]] of waiting) local(name).then(done, fail); waiting.clear(); };
    } catch { /* 워커 없이 간다 */ }
    const draw = async (name) => dress(await (worker
      ? new Promise((done, fail) => { waiting.set(name, [done, fail]); worker.postMessage({ name, rate: sampleRate }); })
      : local(name)));
    draw.end = () => worker?.terminate();
    return draw;
  }

  #wire(body) {
    const ctx = this.#ctx;
    const gain = (value) => new GainNode(ctx, { gain: value });
    const voices = new AudioWorkletNode(ctx, 'yong-voices', { numberOfInputs: 0, numberOfOutputs: 3, outputChannelCount: [2, 2, 1] });
    const limiter = new AudioWorkletNode(ctx, 'yong-limiter', { outputChannelCount: [2], processorOptions: { ceiling: 0.84 } });
    const n = {
      voices, limiter,
      body: new ConvolverNode(ctx, { disableNormalization: true, buffer: body }),
      room: new AudioWorkletNode(ctx, 'yong-room', { outputChannelCount: [2] }),
      strings: gain(2.5), flute: gain(0.095), drums: gain(0.7), bells: gain(0.9), far: gain(0.5), fx: gain(1),
      wet: gain(0),
      music: gain(1), air: gain(0.3), sum: gain(1), fade: gain(0),
      seat: new StereoPannerNode(ctx, { pan: -0.26 }),
      deep1: new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 20000, Q: 0.6 }),
      deep2: new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 20000, Q: 0.9 }),
      floor: new BiquadFilterNode(ctx, { type: 'highpass', frequency: 28, Q: 0.7 }),
      ear: new AnalyserNode(ctx, { fftSize: 2048, smoothingTimeConstant: 0.55 }),
    };
    n.deep1.frequency.automationRate = n.deep2.frequency.automationRate = 'k-rate';
    const send = (from, amount) => from.connect(gain(amount)).connect(n.wet);
    voices.connect(n.body, 0);
    voices.connect(n.body, 1);
    n.body.connect(n.strings).connect(n.music);
    voices.connect(n.seat, 2);
    n.seat.connect(n.flute).connect(n.music);
    for (const bus of [n.drums, n.bells, n.far]) bus.connect(n.music);
    send(n.strings, 1); send(n.flute, 1.25); send(n.drums, 0.55); send(n.bells, 1.1); send(n.far, 1.6); send(n.fx, 0.4);
    n.wet.connect(n.room).connect(n.music);
    n.music.connect(n.sum); n.air.connect(n.sum); n.fx.connect(n.sum);
    n.sum.connect(n.deep1).connect(n.deep2).connect(n.floor).connect(n.fade).connect(limiter);
    limiter.connect(ctx.destination);
    limiter.connect(n.ear);
    this.#bins = new Float32Array(n.ear.frequencyBinCount);
    this.#wave = new Float32Array(1024);
    this.#nodes = n;
    this.#score = new Score({
      pluck: (at, i, note, guest) => this.#pluck(at, i, note, guest),
      flute: (note) => voices.port.postMessage({ kind: 'flute', notes: [note] }),
      hit: (name, at, amp, opts) => this.#hit(name, at, amp, opts),
      bell: (name, i, at, amp, far) => this.#bell(name, i, at, amp, far),
    });
  }

  // 탭이 가려지면 쉬고, 전화 같은 방해가 끝나면 다시 잇는다.
  #watch() {
    if (!this.#own) return;
    const ctx = this.#ctx;
    const wake = () => { if (this.#on && !document.hidden && ctx.state !== 'running') ctx.resume().catch(() => {}); };
    document.addEventListener('visibilitychange', () => {
      if (!this.#on || this.away?.()) return; // away: 용이 작은 창에 나가 있으면 탭이 가려져도 계속 울린다
      const { fade } = this.#nodes;
      if (!document.hidden) { wake(); target(fade.gain, 1, ctx.currentTime, 0.4); return; }
      target(fade.gain, 0, ctx.currentTime, 0.06);
      setTimeout(() => { if (document.hidden) ctx.suspend(); }, 300);
    });
    ctx.addEventListener('statechange', wake);
    // 손가락을 댈 때가 아니라 뗄 때 허락하는 브라우저도 있다
    for (const kind of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(kind, wake, { passive: true });
  }

  #tune(now) {
    this.#tuned = now;
    const { wet, room, deep1, deep2, music } = this.#nodes;
    const p = this.#p;
    for (const name in BEDS) this.#bed(name, lut(BEDS[name], p), now);
    target(wet.gain, lut(WET, p), now, 0.4);
    target(room.parameters.get('decay'), lut(DECAY, p), now, 0.4);
    target(room.parameters.get('early'), lut(EARLY, p), now, 0.4);
    const cut = 20000 * 0.0175 ** Math.max(this.#muffle, lut(POND, p));
    target(deep1.frequency, cut, now, 0.09);
    target(deep2.frequency, cut, now, 0.09);
    if (now > this.#ducked) target(music.gain, this.#score.song ? 1.12 : 1, now, 0.5);
    this.#pullTight(now);
  }

  #bed(name, level, now) {
    let bed = this.#beds.get(name);
    if (!bed) {
      const buffer = this.#buffers.get(name);
      if (level < 0.002 || !buffer) return;
      const out = new GainNode(this.#ctx, { gain: 0 });
      out.connect(this.#nodes.air);
      // 물살과 바람은 다른 빠르기로 겹쳐 반복이 귀에 잡히지 않게 한다. 고른 소리와 음높이가 있는 소리는 한 겹이면 된다.
      const srcs = (GUSTY.has(name) ? [1, 0.83] : [1]).map((playbackRate) => {
        const src = new AudioBufferSourceNode(this.#ctx, { buffer, loop: true, playbackRate });
        src.connect(out);
        src.start(now, Math.random() * buffer.duration);
        return src;
      });
      bed = { out, srcs, heard: now };
      this.#beds.set(name, bed);
    }
    target(bed.out.gain, level, now, 0.35);
    if (level >= 0.002) bed.heard = now;
    else if (now - bed.heard > 3) this.#dropBed(name);
  }

  #dropBed(name) {
    const { srcs, out } = this.#beds.get(name);
    for (const src of srcs) src.stop();
    out.disconnect();
    this.#beds.delete(name);
  }

  // 기운을 모으는 동안: 바닥음이 5도까지 차오르고 활이 점점 잘게 떤다.
  #pullTight(now) {
    const x = this.#pull;
    let t = this.#tension;
    if (!t) {
      const buffer = this.#buffers.get('drone');
      if (x < 0.01 || !buffer) return;
      const ctx = this.#ctx;
      t = {
        src: new AudioBufferSourceNode(ctx, { buffer, loop: true }),
        cut: new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 200, Q: 1.2 }),
        shake: new GainNode(ctx, { gain: 0.8 }),
        lfo: new OscillatorNode(ctx, { frequency: 5 }),
        depth: new GainNode(ctx, { gain: 0.1 }),
        out: new GainNode(ctx, { gain: 0 }),
        heard: now,
      };
      t.src.connect(t.cut).connect(t.shake).connect(t.out).connect(this.#nodes.fx);
      t.lfo.connect(t.depth).connect(t.shake.gain);
      t.src.start(); t.lfo.start();
      this.#tension = t;
    }
    target(t.src.playbackRate, 2 ** ((x * 7) / 12), now, 0.12);
    target(t.cut.frequency, 180 * 14 ** x, now, 0.12);
    target(t.lfo.frequency, mix(4.5, 13, x), now, 0.12);
    target(t.depth.gain, mix(0.1, 0.5, x), now, 0.12);
    target(t.out.gain, 1.1 * x ** 1.3, now, 0.12);
    if (x >= 0.01) t.heard = now;
    else if (now - t.heard > 1.5) this.#dropTension();
  }

  #dropTension() {
    const t = this.#tension;
    if (!t) return;
    t.src.stop(); t.lfo.stop();
    t.out.disconnect();
    this.#tension = null;
  }

  // 큰 소리가 지나가는 동안 음악이 잠깐 물러선다.
  #duck(amount, hold) {
    if (!this.#live) return;
    const now = this.#ctx.currentTime;
    this.#ducked = now + hold;
    target(this.#nodes.music.gain, 1 - amount, now, 0.05);
  }

  #pluck(at, i, note, guest = false) {
    this.#nodes.voices.port.postMessage({ kind: 'pluck', bank: guest ? 1 : 0, i, at, note });
  }

  #hush(bank, t60) { this.#nodes.voices.port.postMessage({ kind: 'hush', bank, t60 }); }

  #bell(name, i, at, amp, far) {
    const base = i & ~1;
    this.#hit(name + base, at, amp, { rate: STRING_HZ[i] / STRING_HZ[base], pan: (i - 5.5) * 0.07 + (name === 'stone' ? 0.12 : -0.2), bus: far ? 'far' : 'bells' });
  }

  #hit(name, at, amp, { rate = 1, pan = 0, far = false, bus = far ? 'far' : 'drums', cut = 0, bloom = 0, song = false } = {}) {
    const buffer = this.#live && this.#buffers.get(name);
    if (!buffer || amp < 0.0005) return;
    const ctx = this.#ctx;
    const src = new AudioBufferSourceNode(ctx, { buffer, playbackRate: rate });
    const from = Math.max(at, ctx.currentTime);
    const level = new GainNode(ctx, { gain: bloom ? 0 : amp });
    if (bloom) level.gain.setTargetAtTime(amp, from, bloom / 3); // 치는 순간을 지우고 부풀어 오르게
    const side = new StereoPannerNode(ctx, { pan: clamp(pan, -1, 1) });
    (cut ? src.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: cut, Q: 0.5 })) : src).connect(level).connect(side).connect(this.#nodes[bus]);
    const shot = { src, song };
    this.#shots.add(shot);
    src.onended = () => { side.disconnect(); this.#shots.delete(shot); };
    src.start(from);
  }

  // 화면이 음악에 맞춰 숨 쉬게 하는 값. 대역의 세기를 데시벨로 재어 0..1로 옮긴다.
  #meter() {
    const { ear } = this.#nodes;
    const bins = this.#bins, wave = this.#wave, { levels } = this;
    ear.getFloatFrequencyData(bins);
    ear.getFloatTimeDomainData(wave);
    const hz = this.#ctx.sampleRate / ear.fftSize;
    const ease = (key, power, quiet, loud) => {
      const x = this.#on ? clamp((10 * Math.log10(power + 1e-12) - quiet) / (loud - quiet)) : 0;
      levels[key] += (x - levels[key]) * (x > levels[key] ? 0.5 : 0.12);
      if (levels[key] < 0.0005) levels[key] = 0;
    };
    const band = (from, to) => {
      let s = 0;
      for (let i = Math.round(from / hz); i < to / hz; i++) s += 10 ** (bins[i] / 10);
      return s;
    };
    let e = 0;
    for (let i = 0; i < wave.length; i++) e += wave[i] * wave[i];
    ease('low', band(30, 180), -58, -26);
    ease('mid', band(180, 2000), -54, -27);
    ease('high', band(2000, 9000), -76, -40);
    ease('rms', e / wave.length, -42, -14);
  }
}
