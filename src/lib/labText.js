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
