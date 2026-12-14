// PacketLab 백엔드(Python, FastAPI) 호출 모음.
import { authEnabled, getAccessToken } from "@/lib/supabase";

// 기본 주소: 화면을 연 호스트의 8000번 포트 (예: http://10.0.0.5:3000 으로 열면 http://10.0.0.5:8000)
// 다른 곳을 쓰려면 .env.local 에 NEXT_PUBLIC_API_URL=http://주소:8000 (Caddy로 배포하면 NEXT_PUBLIC_API_URL=/)

export function apiBase() {
  const env = process.env.NEXT_PUBLIC_API_URL;
  // "/" : 화면과 같은 주소 (Caddy가 /api/* 를 백엔드로 넘길 때)
  if (env === "/") return typeof window === "undefined" ? "" : window.location.origin;
  if (env) return env.replace(/\/$/, "");
  if (typeof window === "undefined") return "http://localhost:8000";
  return `${window.location.protocol}//${window.location.hostname}:8000`;
}

// 서버에 ADMIN_KEY를 정했으면 공용 작업(ESP32 전송 단계 변경·전체 초기화)에 이 키가 필요하다. 이 브라우저에만 보관한다.
// 로그인 기능이 꺼져 있으면 실습실이 하나라 방어 단계 변경·초기화가 곧 공용 작업이다.
const ADMIN_KEY_STORAGE = "packetlab.adminKey";

export function getAdminKey() {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(ADMIN_KEY_STORAGE) ?? "";
}

export function setAdminKey(key) {
  if (key) window.localStorage.setItem(ADMIN_KEY_STORAGE, key);
  else window.localStorage.removeItem(ADMIN_KEY_STORAGE);
}

// 학생별 실습(로그인 기능 켜짐)이면 내 단계·내 초기화는 로그인만으로 되고, 관리자 키를 붙이면 공용 작업이 된다
const SHARED = !authEnabled;

async function request(method, path, body, { admin = false } = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (admin) {
    const key = getAdminKey();
    if (key) headers["X-Admin-Key"] = key;
  }
  // 로그인했으면 학교 계정 토큰을 붙인다 (공격 실행·내 기록에 필요)
  const token = await getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(apiBase() + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.error?.message ?? `HTTP ${res.status}`);
    err.code = data?.error?.code;
    throw err;
  }
  return data;
}

// 한눈에 보는 상태: 방어 단계, ESP32 온라인 여부, 내 센서 값 vs 서버가 믿는 값, 최근 위조(incident)
export const getState = () => request("GET", "/api/state");

// 방어 단계 0~4. 학생별 실습이면 내 실습의 단계 (다른 학생과 ESP32에는 영향 없음)
// 응답: { defense_level: 내 단계, device_level: 실제 ESP32 전송 단계 }
export const getDefense = () => request("GET", "/api/defense");
export const setDefense = (level) => request("PUT", "/api/defense", { level }, { admin: SHARED });
// 실제 ESP32가 보내는 단계 (교사, 관리자 키). 펌웨어가 다음 전송부터 따른다
export const setDeviceLevel = (level) => request("PUT", "/api/device/level", { level }, { admin: true });

// 공격: type = "sniff" | "forge" | "replay". forge는 temperature(기본 40)로 바꿔 보낸다
export const runAttack = (type, { temperature = 40, humidity } = {}) =>
  request("POST", "/api/attacks", { type, temperature, humidity }, { admin: SHARED });
export const listAttacks = (limit = 20) => request("GET", `/api/attacks?limit=${limit}`);
export const getStats = () => request("GET", "/api/attacks/stats");

// 패킷: layers = { ethernet, ip, tcp, http_header, body } 바이트 수 (암호문이면 { ethernet, ip, tcp, tls })
export const getLatestPacket = () => request("GET", "/api/packets/latest");
export const listPackets = (limit = 20) => request("GET", `/api/packets?limit=${limit}`);

// 최근 N초 측정값 (그래프용). source가 "attack"인 점이 위조·재전송으로 들어간 값
export const getHistory = (seconds = 300) => request("GET", `/api/readings/history?seconds=${seconds}`);

// 초기화: 방어 0단계, 공격 기록 삭제. 학생별 실습이면 내 것만
export const resetLab = () => request("POST", "/api/reset", undefined, { admin: SHARED });
// 전체 초기화 (교사, 관리자 키): ESP32와 모든 학생을 0단계로, 모든 공격 기록 삭제
export const resetAll = () => request("POST", "/api/reset/all", undefined, { admin: true });

export const getHealth = () => request("GET", "/api/health");

// 내 계정: 이름·이메일과 단계별 내 공격 통계, 내 공격 기록
export const getMe = () => request("GET", "/api/me");
export const listMyAttacks = (limit = 50) => request("GET", `/api/me/attacks?limit=${limit}`);

// 실시간 이벤트 구독. 반환값을 호출하면 구독 해제
// 이벤트: state(처음 1번), reading, packet, attack, defense, timeline, reset
export function subscribe(onEvent) {
  const es = new EventSource(apiBase() + "/api/stream");
  const names = ["state", "reading", "packet", "attack", "defense", "timeline", "reset"];
  names.forEach((name) =>
    es.addEventListener(name, (e) => onEvent(name, JSON.parse(e.data)))
  );
  es.onerror = () => onEvent("connection", { ok: false });
  es.onopen = () => onEvent("connection", { ok: true });
  return () => es.close();
}
