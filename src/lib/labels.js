// 여러 화면에서 같이 쓰는 이름·설명 모음

export const ATTACK_NAMES = { sniff: "도청", forge: "위조", replay: "재전송" };
export const ATTACK_TYPES = ["sniff", "forge", "replay"];

export const ATTACK_INFO = {
  sniff: "오가는 패킷을 몰래 엿봐요. 헤더와 값이 그대로 보이는지 확인해요.",
  forge: "훔친 정보로 가짜 온도 값을 만들어 서버에 보내요.",
  replay: "예전에 가로챈 요청을 그대로 다시 보내요.",
};

export const DEFENSE_LEVELS = [
  { level: 0, name: "없음", desc: "아무 확인 없이 값을 받아요." },
  { level: 1, name: "고정 토큰", desc: "요청에 든 고정 토큰만 확인해요. 도청하면 토큰이 그대로 보여요." },
  { level: 2, name: "서명 HMAC", desc: "본문을 비밀 키로 서명해요. 키가 없으면 값을 못 바꾸지만 옛 요청은 다시 보낼 수 있어요." },
  { level: 3, name: "서명+일회용 번호", desc: "시각과 일회용 번호까지 서명해요. 같은 요청을 다시 보내면 거부돼요." },
  { level: 4, name: "TLS 암호화", desc: "전송 내용 전체를 암호화해요. 도청해도 암호문만 보여요." },
];

// 이론상 공격이 통하는 방어 단계
export const WORKS_AT = { sniff: [0, 1, 2, 3], forge: [0, 1], replay: [0, 1, 2] };

// 패킷을 이루는 층: key는 서버가 보내는 layers 이름
export const LAYERS = [
  { key: "ethernet", name: "이더넷", color: "bg-slate-300" },
  { key: "ip", name: "IP", color: "bg-blue-200" },
  { key: "tcp", name: "TCP", color: "bg-blue-300" },
  { key: "http_header", name: "HTTP 헤더", color: "bg-blue-400" },
  { key: "body", name: "본문", color: "bg-amber-300" },
  { key: "tls", name: "TLS 암호문", color: "bg-violet-300" },
];

export const fmtTime = (seconds) =>
  typeof seconds === "number" ? new Date(seconds * 1000).toLocaleTimeString("en-GB") : "--";

// 서버 통계(by_level)에서 단계·공격 종류별 시도/성공 횟수 꺼내기
export function cell(stats, level, type) {
  const c = stats?.by_level?.[level]?.[type];
  return { attempts: c?.attempts ?? 0, successes: c?.successes ?? 0 };
}
