// 마이크에 부는 숨의 세기를 읽는다. 소리는 이 기기 안에서 세기만 재고 녹음하거나 보내지 않는다.
//
//   const breath = new Breath();
//   await breath.start();                  // 실패하면 한국어 문장이 담긴 Error
//   매 프레임: breath.update();  바람세기 = breath.level;

const WINDOW = 0.08;        // 초, 한 번에 들여다보는 길이. 이보다 짧으면 낮은 목소리의 배음을 갈라 보지 못한다
const LOW = [90, 400];      // Hz, 마이크를 때리는 바람은 거의 다 이 아래에 몰린다. 더 낮은 쪽은 책상 울림이 섞인다
const HIGH = [500, 2000];   // Hz, 견줄 자리. 말할 때 새는 숨과 스피커로 나온 바람 소리는 이쪽이 더 크다
const GRAIN = [90, 1000];   // Hz, 배음이 있는지 살필 자리
const CALIBRATE = 0.5;      // 초, 켜자마자 주변 소음을 재는 시간
const QUIET = -48;          // dB, 켜자마자 이보다 시끄러우면 소음이 아니라 벌써 불고 있는 것일 수 있다
const FAINT = -52;          // dB, 이보다 작은 소리는 부는 것으로 치지 않는다
const ABOVE = 10;           // dB, 주변 소음보다 이만큼은 커야 한다
const RANGE = 30;           // dB, 겨우 들리는 숨(0)에서 힘껏 부는 숨(1)까지
const BREATHLESS = 9;       // 초, 사람은 이보다 오래 쉬지 않고 불지 못한다. 더 이어지면 선풍기 같은 소음이다

const clamp = v => Math.min(1, Math.max(0, v));
const ramp = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const ease = (dt, tau) => 1 - Math.exp(-dt / tau);

/** AnalyserNode의 스펙트럼(dB)에서 부는 숨만 골라 0..1로 바꾼다. 브라우저가 없어도 돌아간다. */
export class BreathMeter {
  level = 0;
  #age = 0;
  #floor = 0;         // 주변 소음의 크기(dB)
  #grain = 0;
  #body = 0;          // 천천히 따라가는 크기. 소리가 잦아드는 중인지 견준다
  #trust = 0;         // 부는 소리가 끊기지 않고 이어질수록 1에 가까워진다
  #lasting = 0;       // 쉬지 않고 불고 있는 시간(초)

  read(spectrum, sampleRate, dt) {
    const hz = sampleRate / 2 / spectrum.length, at = f => Math.round(f / hz), db = i => Math.max(-160, spectrum[i]);
    const loud = ([from, to]) => {
      let sum = 0;
      for (let i = at(from); i <= at(to); i++) sum += 10 ** (db(i) / 10);
      return 10 * Math.log10(sum) + 8.2;          // 창 함수가 깎은 만큼 되돌려 실제 크기(dBFS)로
    };
    // 난류는 이웃한 칸이 제멋대로 5dB쯤 들쭉날쭉하다. 목소리와 음악은 배음이 솟아 훨씬 거칠고, 툭 치는 소리는 훨씬 매끄럽다
    const step = Math.max(2, at(58)), from = at(GRAIN[0]), to = at(GRAIN[1]);
    let rough = 0;
    for (let i = from; i <= to; i++) rough += Math.abs(db(i) - (db(i - step) + db(i + step)) / 2);
    this.#grain += (rough / (to - from + 1) - this.#grain) * (this.#age ? ease(dt, 0.04) : 1);

    const low = loud(LOW);
    if (this.#age < CALIBRATE) {
      this.#floor = Math.min(QUIET, this.#age ? this.#floor + (low - this.#floor) * ease(dt, 0.12) : low);
      this.#body = low;
      this.#age += dt;
      return this.level;
    }
    // 세게 불수록 높은 소리도 따라 커지므로, 큰 소리일수록 저역이 덜 두드러져도 봐준다
    const deep = low - loud(HIGH) + 9 * clamp((low + 40) / 18);
    const airy = ramp(3.4, 4.2, this.#grain) * (1 - ramp(6.6, 7.8, this.#grain)) * ramp(3, 7, deep);
    const strength = clamp((low - Math.max(this.#floor + ABOVE, FAINT)) / RANGE), blowing = strength && airy;
    this.#body += (low - this.#body) * ease(dt, 0.1);
    // 무슨 소리든 잦아드는 꼬리는 바람처럼 들린다. 그동안은 믿음을 키우지 않는다
    if (blowing < this.#trust) this.#trust += (blowing - this.#trust) * ease(dt, 0.05);
    else if (low > this.#body - 3) this.#trust += (blowing - this.#trust) * ease(dt, 0.11);
    this.#lasting = this.#trust > (this.#lasting ? 0.2 : 0.5) ? this.#lasting + dt : 0;     // 숨을 들이쉴 만큼 끊겨야 다시 센다
    // 소음은 줄면 바로, 늘면 천천히 따라간다. 선풍기를 켜도 얼마 뒤에는 잠잠해진다
    const rise = this.#lasting > BREATHLESS ? 20 : this.#lasting ? 0.7 : 2;
    this.#floor += low < this.#floor ? (low - this.#floor) * ease(dt, 0.25) : Math.min(low - this.#floor, rise * dt);
    const target = strength * ramp(0.4, 0.8, this.#trust);
    this.level += (target - this.level) * ease(dt, target > this.level ? 0.03 : 0.14);
    if (this.level < 0.002) this.level = 0;
    return this.level;
  }
}

function micTrouble({ name }) {
  if (name === 'NotAllowedError' || name === 'SecurityError') return '마이크를 쓸 수 없습니다. 주소창의 마이크 표시를 눌러 허용한 뒤 다시 시도해 주세요.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return '연결된 마이크를 찾지 못했습니다. 마이크를 꽂거나 켠 뒤 다시 시도해 주세요.';
  if (name === 'NotReadableError' || name === 'AbortError') return '마이크를 열지 못했습니다. 다른 프로그램이 쓰고 있다면 닫은 뒤 다시 시도해 주세요.';
  return '마이크를 여는 중에 문제가 생겼습니다. 잠시 뒤 다시 시도해 주세요.';
}

export class Breath {
  level = 0;          // 지금 얼마나 세게 불고 있는지 0..1
  #run = null;

  get on() { return Boolean(this.#run?.ears); }

  /** 마이크를 연다. 사람이 누른 순간에 불러야 한다. 도중에 stop()을 부르면 조용히 끝나고 on은 false로 남는다. */
  start() {
    if (!this.#run) {
      const run = this.#run = { context: null, stream: null, ears: null };
      run.started = this.#open(run).catch(error => {
        if (this.#run !== run) return;
        this.stop();
        throw error;
      });
    }
    return this.#run.started;
  }

  stop() {
    const run = this.#run;
    this.#run = null;
    this.level = 0;
    run?.stream?.getTracks().forEach(track => track.stop());
    run?.context?.close();
  }

  /** 화면을 그릴 때마다 부른다. */
  update() {
    const run = this.#run;
    if (!run?.ears) return;
    const heard = run.context.currentTime, now = performance.now() / 1000;
    if (heard - run.heard < 0.01) {
      if (now - run.at > 0.3) this.level = 0;      // 전화가 오는 등으로 소리가 끊기면 불던 세기에 멈춰 있지 않게 한다
      return;
    }
    const dt = Math.min(0.1, heard - run.heard);
    run.heard = heard;
    run.at = now;
    run.ears.getFloatFrequencyData(run.spectrum);
    this.level = run.meter.read(run.spectrum, run.context.sampleRate, dt);
  }

  async #open(run) {
    if (!globalThis.navigator?.mediaDevices?.getUserMedia || !globalThis.AudioContext) {
      throw new Error(globalThis.isSecureContext === false ? '마이크는 https로 시작하는 안전한 주소에서만 열 수 있습니다.' : '이 브라우저에서는 마이크를 쓸 수 없습니다.');
    }
    const context = run.context = new AudioContext();       // 허락을 기다린 뒤에 만들면 사파리가 소리를 막는다
    context.resume().catch(() => {});
    let stream;
    try {
      // 통화용 보정은 바람 소리를 잡음으로 보고 지워 버리므로 모두 끈다
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (error) {
      throw new Error(micTrouble(error), { cause: error });
    }
    if (this.#run !== run) { stream.getTracks().forEach(track => track.stop()); return; }
    run.stream = stream;
    stream.getAudioTracks()[0].addEventListener('ended', () => { if (this.#run === run) this.stop(); });   // 마이크가 뽑혔다
    const ears = context.createAnalyser();
    ears.fftSize = 2 ** Math.ceil(Math.log2(context.sampleRate * WINDOW));
    ears.smoothingTimeConstant = 0;
    context.createMediaStreamSource(stream).connect(ears);
    Object.assign(run, { ears, meter: new BreathMeter(), spectrum: new Float32Array(ears.frequencyBinCount), heard: context.currentTime, at: performance.now() / 1000 });
  }
}
