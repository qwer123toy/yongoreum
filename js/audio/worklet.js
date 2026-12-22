// 오디오 스레드에서 도는 세 가지: 실시간 악기(가야금 두 대와 대금), 울림방, 마지막 리미터.
import { StringBank } from './strings.js';
import { Daegeum } from './daegeum.js';
import { Room } from './room.js';

// 여음을 앞으로 당기는 가벼운 압축(2:1). 뜯는 순간을 눅여 뒤따르는 농현이 들리게 한다.
class Lean {
  constructor() {
    this.env = 0;
    this.up = 1 - Math.exp(-1 / (sampleRate * 0.0005));
    this.down = 1 - Math.exp(-1 / (sampleRate * 0.14));
  }

  run(l, r, n) {
    let { env } = this;
    for (let i = 0; i < n; i++) {
      const x = Math.max(Math.abs(l[i]), Math.abs(r[i]));
      env += (x - env) * (x > env ? this.up : this.down);
      if (env < KNEE) continue;
      const g = Math.sqrt(KNEE / env);
      l[i] *= g; r[i] *= g;
    }
    this.env = env;
  }
}
const KNEE = 0.05;

// 출력 0은 악보가 타는 가야금, 1은 손님이 타는 가야금, 2는 대금.
class Voices extends AudioWorkletProcessor {
  constructor() {
    super();
    this.banks = [new StringBank(sampleRate), new StringBank(sampleRate)];
    this.lean = [new Lean(), new Lean()];
    this.flute = new Daegeum(sampleRate);
    this.queue = [];
    this.port.onmessage = ({ data }) => this.take(data);
  }

  take({ kind, bank, i, at, note, notes, t60 }) {
    const { queue } = this;
    if (kind === 'pluck') {
      let k = queue.length;
      while (k && queue[k - 1].at > at) k--;
      queue.splice(k, 0, { bank, i, at, note });
    } else if (kind === 'flute') this.flute.play(notes);
    else if (kind === 'hush') { // 예약된 음을 버리고 울리던 줄은 손바닥으로 덮는다
      this.queue = queue.filter((q) => q.bank !== bank);
      this.banks[bank].mute(t60);
      if (bank === 0) this.flute.release();
    }
  }

  process(_, [score, guest, wind]) {
    const n = score[0].length;
    const end = currentTime + n / sampleRate;
    const { queue, banks, lean } = this;
    while (queue.length && queue[0].at < end) {
      const { bank, i, at, note } = queue.shift();
      banks[bank].pluck(i, Math.min(n - 1, Math.max(0, Math.round((at - currentTime) * sampleRate))), note);
    }
    [score, guest].forEach(([l, r], k) => {
      banks[k].process(l, r, n);
      lean[k].run(l, r, n);
    });
    this.flute.process(wind[0], n, currentTime);
    return true;
  }
}

class Space extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'decay', defaultValue: 2, automationRate: 'k-rate' }, { name: 'early', defaultValue: 0.3, automationRate: 'k-rate' }];
  }

  constructor() {
    super();
    this.room = new Room(sampleRate);
    this.still = new Float32Array(128);
  }

  process([input], [out], { decay, early }) {
    const l = input[0] || this.still, r = input[1] || l;
    this.room.set(decay[0]);
    this.room.process(l, r, out[0], out[1], out[0].length, early[0]);
    return true;
  }
}

// 4ms 앞을 내다보고 미리 내려가는 리미터. 천둥과 북과 포효가 겹쳐도 천장을 넘지 않는다.
class Limiter extends AudioWorkletProcessor {
  constructor({ processorOptions: { ceiling } }) {
    super();
    const size = Math.round(sampleRate * 0.004);
    this.ceiling = ceiling;
    this.size = size;
    this.delay = [new Float32Array(size), new Float32Array(size)];
    this.gains = new Float32Array(size).fill(1);
    this.sum = size;
    this.env = 1;
    this.release = 1 - Math.exp(-1 / (sampleRate * 0.16));
    // 창 안의 최솟값을 구하는 단조 큐
    this.mask = 2 ** Math.ceil(Math.log2(size + 1)) - 1;
    this.val = new Float32Array(this.mask + 1);
    this.pos = new Float64Array(this.mask + 1);
    this.head = 0;
    this.tail = 0;
    this.clock = 0;
  }

  process([input], [out]) {
    const n = out[0].length;
    const a = input[0], b = input[1] || a;
    const { delay: [da, db], gains, size, mask, val, pos, ceiling, release } = this;
    let { sum, env, head, tail, clock } = this;
    for (let i = 0; i < n; i++, clock++) {
      const x = a ? a[i] : 0, y = b ? b[i] : 0;
      const top = Math.max(x < 0 ? -x : x, y < 0 ? -y : y);
      const need = top > ceiling ? ceiling / top : 1;
      while (tail > head && val[(tail - 1) & mask] >= need) tail--;
      val[tail & mask] = need; pos[tail & mask] = clock; tail++;
      if (pos[head & mask] <= clock - size) head++;
      const low = val[head & mask];
      env = low < env ? low : env + (low - env) * release;
      const k = clock % size;
      sum -= gains[k]; gains[k] = env; sum += gains[k];
      const g = sum / size;
      out[0][i] = da[k] * g; out[1][i] = db[k] * g;
      da[k] = x; db[k] = y;
    }
    Object.assign(this, { sum, env, head, tail, clock });
    return true;
  }
}

registerProcessor('yong-voices', Voices);
registerProcessor('yong-room', Space);
registerProcessor('yong-limiter', Limiter);
