// 여러 화면이 함께 쓰는 이름과 설명

export const ATTACK_NAMES = { sniff: "도청", forge: "위조", replay: "재전송" };
export const ATTACK_TYPES = ["sniff", "forge", "replay"];

export const ATTACK_INFO = {
  sniff: "오가는 패킷을 엿보고 헤더와 측정값을 읽는다.",
  forge: "엿본 요청을 재료로 온도·습도를 바꿔 서버에 보낸다.",
  replay: "엿본 요청을 한 글자도 바꾸지 않고 그대로 다시 보낸다.",
};

export const defenseSteps = [
  { level: 0, name: "없음" },
  { level: 1, name: "고정 토큰" },
  { level: 2, name: "서명 HMAC" },
  { level: 3, name: "서명+일회용 번호" },
  { level: 4, name: "TLS 암호화" },
];

// 단계별로 서버가 무엇을 확인하는지, 왜 어떤 공격이 막히는지
export const DEFENSE_INFO = [
  {
    checks: "아무것도 확인하지 않고 받은 값을 그대로 저장한다.",
    weakness: "누구나 값을 보내면 서버가 믿는다.",
  },
  {
    checks: "X-Device-Token 헤더가 미리 정한 토큰과 같은지 확인한다.",
    weakness: "토큰이 평문으로 오가서 도청하면 그대로 훔쳐 쓸 수 있다.",
  },
  {
    checks: "X-Signature가 비밀 키로 본문을 서명한 HMAC-SHA256 값과 같은지 확인한다.",
    weakness: "본문을 바꾸면 서명이 틀리지만, 옛날 요청을 통째로 다시 보내면 서명도 맞는다.",
  },
  {
    checks: "서명에 시각(X-Timestamp)과 일회용 번호(X-Nonce)를 넣고, 30초가 지났거나 이미 쓴 번호면 거부한다.",
    weakness: "값은 지킬 수 있지만 내용은 여전히 평문이라 엿볼 수 있다.",
  },
  {
    checks: "3단계에 더해 HTTPS(Caddy)를 거친 요청만 받는다.",
    weakness: "도청자는 암호문만 얻어 헤더와 값을 읽을 수 없다.",
  },
];

// 단계별로 기대하는 공격 결과 (server/scripts/selftest.py 와 같은 표). true = 공격 성공
export const EXPECTED = [
  { sniff: true, forge: true, replay: true },
  { sniff: true, forge: true, replay: true },
  { sniff: true, forge: false, replay: true },
  { sniff: true, forge: false, replay: false },
  { sniff: false, forge: false, replay: false },
];

export const fmt = (v, digits) => (typeof v === "number" ? v.toFixed(digits) : "--");

// 서버 시각(초)을 "오후 1:55:02"처럼
export const timeText = (sec) =>
  sec ? new Date(sec * 1000).toLocaleTimeString("ko-KR") : "--";

// 단계 × 공격마다 "왜 뚫리는지 / 왜 막히는지" 한 줄 설명. EXPECTED 표와 같은 순서
export const WHY = [
  {
    sniff: "패킷이 평문이라 본문의 온도·습도가 그대로 보여요.",
    forge: "서버가 아무것도 확인하지 않아서, 누가 보냈든 받은 값을 그대로 저장해요.",
    replay: "서버가 옛날 요청인지 확인하지 않아서 같은 요청을 또 받아들여요.",
  },
  {
    sniff: "토큰도 헤더에 평문으로 실려 가서, 엿보면 토큰까지 보여요.",
    forge: "훔친 토큰만 붙이면 서버는 진짜 ESP32로 착각해요. 토큰은 '누구인지'만 보여 줄 뿐 내용이 바뀌었는지는 모르거든요.",
    replay: "토큰이 그대로 들어 있는 요청이라 다시 보내도 통과해요.",
  },
  {
    sniff: "서명이 붙어도 내용은 평문이에요. 서명은 '안 바뀌었다'는 증명일 뿐 내용을 숨겨 주지 않아요.",
    forge: "본문을 한 글자만 바꿔도 HMAC 서명이 완전히 달라져요. 비밀 키가 없으니 새 서명을 만들 수 없어서 막혀요.",
    replay: "요청을 한 글자도 안 바꾸면 본문과 서명이 여전히 짝이 맞아요. 서버는 '언제' 보낸 요청인지 모르니까 통과해요.",
  },
  {
    sniff: "시각과 일회용 번호가 더해져도 여전히 평문이라 읽을 수 있어요.",
    forge: "서명에 본문·시각·번호가 모두 들어가서 어느 하나만 바꿔도 서명이 틀려요.",
    replay: "서버가 한 번 쓴 번호(nonce)를 기억하고 30초 지난 요청은 버려서, 똑같은 요청은 두 번 통과하지 못해요.",
  },
  {
    sniff: "TLS로 암호화돼서 도청자는 뜻을 알 수 없는 암호문만 얻어요.",
    forge: "헤더와 본문을 읽을 수 없으니 위조할 재료가 없어요. 3단계 서명 검사도 그대로 있어요.",
    replay: "암호문 속 요청을 꺼낼 수 없고, 꺼내더라도 3단계처럼 일회용 번호에 막혀요.",
  },
];

// 서버가 공격을 거부할 때 돌려주는 오류 코드 풀이
export const ERROR_INFO = {
  BAD_TOKEN: { title: "토큰 불일치", text: "X-Device-Token 헤더가 서버가 아는 토큰과 달라요." },
  BAD_SIGNATURE: {
    title: "서명 불일치",
    text: "서버가 비밀 키로 직접 계산한 HMAC 값과 요청의 X-Signature가 달라요. 내용이 바뀌었다는 뜻이에요.",
  },
  STALE: { title: "오래된 요청", text: "X-Timestamp가 30초보다 오래돼서 서버가 버렸어요." },
  NONCE_REUSED: { title: "이미 쓴 번호", text: "X-Nonce가 전에 한 번 쓰인 번호예요. 같은 요청을 다시 보냈다는 증거예요." },
  NOT_HTTPS: { title: "암호화 안 됨", text: "4단계에서는 HTTPS(Caddy)를 거친 요청만 받아요." },
  BAD_BODY: { title: "형식 오류", text: "요청 본문이나 헤더의 형식이 서버가 기대한 모양이 아니에요." },
};

// 방어 설정이 결정한 결과인지, 재료가 없어 공격을 못 한 것인지 구분한다
//   success: 공격 성공 / blocked: 방어가 막음 / not_ready: 엿볼 패킷이 없는 등 준비가 덜 됨
export function attackOutcome(a) {
  if (a.success) return "success";
  const d = a.detail ?? {};
  if (a.defense_level >= 4 || d.status || d.error_code || d.preview_hex) return "blocked";
  return "not_ready";
}

// 받침에 따라 조사를 붙인다: josa("위조", "이", "가") -> "위조가"
export function josa(word, withFinal, withoutFinal) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const hasFinal = code >= 0 && code <= 11171 && code % 28 !== 0;
  return word + (hasFinal ? withFinal : withoutFinal);
}

// 공격 결과를 학생에게 풀어 주는 설명: 왜 이렇게 됐는지, 다음에 무엇을 해 볼지
export function explainAttack(a) {
  const level = a.defense_level;
  const type = a.type;
  const outcome = attackOutcome(a);
  const name = ATTACK_NAMES[type];

  if (outcome === "not_ready") {
    return {
      outcome,
      why: "방어 때문에 막힌 게 아니라, 공격에 쓸 재료(엿본 패킷)가 아직 없어서 실행하지 못했어요.",
      next: "홈 화면에서 ESP32가 연결돼 있는지 확인하고, 값이 한 번 들어온 뒤에 다시 실행해 보세요.",
      mismatch: false,
    };
  }

  const expected = EXPECTED[level]?.[type];
  const mismatch = expected !== undefined && expected !== a.success;
  let next;
  if (a.success) {
    const stopAt = defenseSteps.find((s) => s.level > level && !EXPECTED[s.level][type]);
    next = stopAt
      ? `${stopAt.level}단계(${stopAt.name})에서는 ${josa(name, "이", "가")} 막혀요. 왜 막힐지 먼저 예상해 보고 단계를 올려 확인해 보세요.`
      : "이 공격을 막는 단계는 없어요.";
  } else {
    const still = ATTACK_TYPES.filter((t) => EXPECTED[level][t]);
    next = still.length
      ? `이 단계에서도 ${josa(still.map((t) => ATTACK_NAMES[t]).join("·"), "은", "는")} 통해요. 무엇이 다른지 비교해 보세요.`
      : "이 단계에서는 세 공격이 모두 막혀요. 어떤 방어가 어떤 공격을 막았는지 정리해 보세요.";
  }
  return { outcome, why: WHY[level]?.[type] ?? "", next, mismatch };
}

// 도움말의 용어 사전
export const GLOSSARY = [
  { term: "패킷", text: "네트워크로 보내는 데이터를 작게 나눈 덩어리. 주소·헤더·본문이 들어 있어요." },
  { term: "평문 / 암호문", text: "평문은 누구나 읽을 수 있는 그대로의 글, 암호문은 키 없이는 읽을 수 없게 바꾼 글이에요." },
  { term: "헤더 / 본문", text: "HTTP 요청에서 헤더는 '보내는 사람 메모'(토큰, 서명 등), 본문은 실제 내용(온도·습도)이에요." },
  { term: "토큰", text: "미리 정해 둔 비밀 문자열. 맞으면 진짜 기기로 믿지만, 평문으로 보내면 쉽게 훔쳐져요." },
  { term: "HMAC 서명", text: "비밀 키와 내용을 섞어 만든 지문. 내용이 한 글자만 바뀌어도 지문이 완전히 달라져요." },
  { term: "비밀 키", text: "ESP32와 서버만 아는 값. 이것이 없으면 올바른 서명을 만들 수 없어요." },
  { term: "타임스탬프", text: "요청을 만든 시각. 서버는 너무 오래된 요청을 버려요." },
  { term: "nonce (일회용 번호)", text: "한 번만 쓰는 번호. 서버가 쓴 번호를 기억해 같은 요청이 두 번 들어오는 걸 막아요." },
  { term: "TLS / HTTPS", text: "통신 내용을 암호화하는 규칙. HTTPS는 HTTP를 TLS로 감싼 것이에요." },
  { term: "HTTP 401 / 409", text: "401은 '인증 실패'(토큰·서명이 틀림), 409는 '충돌'(이미 쓴 번호, 오래된 요청)이라는 뜻이에요." },
];
