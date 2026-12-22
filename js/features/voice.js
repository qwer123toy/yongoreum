// 말을 글자로 옮긴다. 브라우저에 들어 있는 음성 인식(Web Speech API)을 쓴다.
//
// 꼭 알려야 할 것: 이 기능을 켜면 브라우저가 말소리를 브라우저 회사의 서버로 보내 글자로 바꿀 수 있다
// (크롬은 구글, 엣지는 마이크로소프트, 사파리는 애플). 이 사이트가 소리를 받거나 저장하지는 않지만,
// 손과 숨 읽기와 달리 소리가 기기 밖으로 나갈 수 있으므로 시작 단추 곁에 이 사실을 적어 두어야 한다.
//
//   if (Voice.supported) voice.start({
//     onText(text, isFinal) { 미리보기(text); if (isFinal) 새기기(text); },   // isFinal은 마지막에 딱 한 번
//     onError(message) { 알림(message); },
//     onEnd() { 단추.disabled = false; },                                     // 어떻게 끝나든 맨 마지막에 한 번
//   });

const Recognition = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;

const PAUSE = 2000;     // ms, 말이 이만큼 끊기면 다 말한 것으로 본다
const SILENCE = 10000;  // ms, 켜고 나서 이만큼 아무 말이 없으면 그만둔다
const PATIENCE = 2000;  // ms, 그만두라고 해도 브라우저가 대답이 없으면 이만큼만 기다린다

const UNKNOWN = '말을 알아듣는 중에 문제가 생겼습니다. 잠시 뒤 다시 시도해 주세요.';
const UNHEARD = '말소리가 들리지 않았습니다. 마이크 가까이에서 다시 말해 주세요.';
const TROUBLE = {
  'no-speech': UNHEARD,
  'audio-capture': '연결된 마이크를 찾지 못했습니다. 마이크를 꽂거나 켠 뒤 다시 시도해 주세요.',
  'not-allowed': '마이크를 쓸 수 없습니다. 주소창의 마이크 표시를 눌러 허용한 뒤 다시 시도해 주세요.',
  'service-not-allowed': '이 기기에서 음성 인식이 꺼져 있습니다. 설정에서 받아쓰기를 켜거나 다른 브라우저에서 다시 시도해 주세요.',
  network: '음성 인식 서버에 닿지 못했습니다. 인터넷 연결을 확인하고, 계속 안 되면 크롬이나 사파리에서 시도해 주세요.',
  'language-not-supported': '이 브라우저는 한국어를 알아듣지 못합니다. 크롬이나 사파리에서 다시 시도해 주세요.',
};

export class Voice {
  static supported = Boolean(Recognition);
  #finish = null;       // 듣는 중이면 '그만 듣기' 함수

  get on() { return Boolean(this.#finish); }

  /** 한 마디를 듣는다. 말이 끊기면 저절로 끝난다. 사람이 누른 순간에 불러야 한다. */
  start({ onText = () => {}, onEnd = () => {}, onError = () => {} } = {}) {
    if (this.on) return;
    if (!Recognition || globalThis.isSecureContext === false) {
      onError(Recognition ? '음성 인식은 https로 시작하는 안전한 주소에서만 쓸 수 있습니다.' : '이 브라우저에는 음성 인식이 없습니다. 크롬이나 사파리에서 다시 시도해 주세요.');
      onEnd();
      return;
    }
    const ear = new Recognition();
    let text = '', failed = false, asked = false, timer = 0;

    const done = () => {
      if (this.#finish !== finish) return;
      clearTimeout(timer);
      this.#finish = null;
      if (text && !failed) onText(text, true);
      else if (!failed && !asked) onError(UNHEARD);
      onEnd();
    };
    const stopIn = ms => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        ear.stop();                                       // 여기까지 들은 말은 확정해서 돌려준다
        timer = setTimeout(() => { ear.abort(); done(); }, PATIENCE);
      }, ms);
    };
    const finish = this.#finish = () => { asked = true; stopIn(0); };

    ear.lang = 'ko-KR';
    ear.interimResults = true;
    ear.onaudiostart = () => stopIn(SILENCE);             // 마이크 허락을 고르는 시간은 빼고 잰다
    ear.onresult = ({ results }) => {
      text = Array.from(results, result => result[0].transcript).join('').replace(/\s+/g, ' ').trim();
      if (text) onText(text, false);
      if (!asked) stopIn(PAUSE);
    };
    ear.onerror = ({ error }) => {
      if (failed) return;
      failed = true;
      if (error !== 'aborted') onError(TROUBLE[error] ?? UNKNOWN);
    };
    ear.onend = done;
    try {
      ear.start();
    } catch {
      failed = true;
      onError(UNKNOWN);
      done();
    }
  }

  /** 그만 듣는다. 그때까지 들은 말이 있으면 onText(말, true)로 돌려준 뒤 onEnd를 부른다. */
  stop() { this.#finish?.(); }
}
