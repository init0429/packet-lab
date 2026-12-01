"use client";

import Link from "next/link";
import { Layers, House, Zap, Shield, ChartColumn, Flag, CircleHelp, User, Wifi, WifiOff, Server, ShieldCheck, Thermometer, Lock, LockOpen } from "lucide-react";
import usePacketLab from "@/hooks/usePacketLab";
import { setDefense } from "@/lib/packetlab";

const menus = [
  { name: "홈", href: "/homee", icon: House },
  { name: "패킷 보기", href: "/packets", icon: Layers },
  { name: "공격 콘솔", href: "/attack", icon: Zap },
  { name: "방어 설정", href: "/defense", icon: Shield },
  { name: "공격 기록", href: "/history", icon: ChartColumn },
  { name: "미션", href: "/mission", icon: Flag },
];

const bottomMenus = [
  { name: "도움말", href: "/help", icon: CircleHelp },
  { name: "내 계정", href: "/account", icon: User },
];

const itemClass = "flex flex-col items-center gap-1.5 w-full rounded-xl py-3 text-xs transition";

function MenuItem({ name, href, icon: Icon, active }) {
  return (
    <Link
      href={href}
      className={`${itemClass} ${
        active ? "bg-blue-700 text-white" : "text-slate-300 hover:bg-white/10"
      }`}
    >
      <Icon size={26} />
      {name}
    </Link>
  );
}

const legends = [
  { name: "일치", color: "bg-green-700" },
  { name: "위조당함", color: "bg-red-700" },
  { name: "방어 성공", color: "bg-blue-700" },
  { name: "통신 두절", color: "bg-white" },
];

const defenseSteps = [
  { level: 0, name: "없음" },
  { level: 1, name: "고정 토큰" },
  { level: 2, name: "서명 HMAC" },
  { level: 3, name: "서명+일회용 번호" },
  { level: 4, name: "TLS 암호화" },
];

const ATTACK_NAMES = { sniff: "도청", forge: "위조", replay: "재전송" };

const fmt = (v, digits) => (typeof v === "number" ? v.toFixed(digits) : "--");

// LED 규칙(Notion 4번)과 같은 우선순위: 통신 두절 > 위조당함 > 방어 성공 > 일치
const STATUS = {
  offline: { title: "통신 두절", box: "bg-slate-100", dot: "bg-white ring-slate-300", head: "text-slate-900", sub: "text-slate-700" },
  forged: { title: "위조당함", box: "bg-red-50", dot: "bg-red-600 ring-red-200", head: "text-red-900", sub: "text-red-800" },
  blocked: { title: "방어 성공", box: "bg-blue-50", dot: "bg-blue-700 ring-blue-200", head: "text-blue-900", sub: "text-blue-800" },
  ok: { title: "일치", box: "bg-green-50", dot: "bg-green-700 ring-green-200", head: "text-green-900", sub: "text-green-800" },
};

function ValueCard({ title, icon: Icon, temp, humidity, danger }) {
  return (
    <div
      className={`rounded-xl border p-5 ${danger ? "border-red-700" : "border-slate-300"}`}
    >
      <p className="flex items-center gap-2 text-sm text-slate-600">
        <Icon size={16} />
        {title}
      </p>
      <p className="mt-2 font-mono text-4xl font-bold text-slate-900">{fmt(temp, 1)}°C</p>
      <p className="mt-2 text-sm text-slate-600">습도 {fmt(humidity, 0)}%</p>
    </div>
  );
}

export default function Home() {
  const lab = usePacketLab();
  const st = lab.state;
  const level = st?.defense_level ?? 0;
  const online = Boolean(st?.device?.online);

  const mine = st?.device_reading;
  // 위조 값은 ESP32가 2초 뒤 덮어쓰므로, 공격 직후 몇 초 동안은 공격으로 들어간 값을 보여 준다
  const believed = lab.compromised ? st?.incident?.reading : st?.believed_reading;

  const last = st?.last_attack;
  const recentlyBlocked = last && !last.success && st.server_time - last.created_at < 3;

  const kind = !online ? "offline" : lab.compromised ? "forged" : recentlyBlocked ? "blocked" : "ok";
  const status = STATUS[kind];
  const diff = mine && believed ? Math.abs(believed.temperature - mine.temperature).toFixed(1) : null;
  const statusText = {
    offline: "ESP32 응답 없음 · LED 흰색 깜빡임",
    forged: `LED 빨강 깜빡임 · 두 값의 차이 ${diff ?? "--"}°C`,
    blocked: `방금 ${ATTACK_NAMES[last?.type] ?? ""} 공격이 차단됨 · LED 파랑 3회`,
    ok: "서버가 내 값을 그대로 믿고 있음 · LED 초록",
  }[kind];

  return (
    <div className="min-h-dvh bg-slate-50">
      {/* 세로 navbar */}
      <nav className="fixed top-0 left-0 flex flex-col items-center w-24 h-dvh overflow-y-auto bg-[#141a2e] px-2 py-4">
        <Layers size={36} className="shrink-0 text-white mb-6" />

        <div className="flex flex-col gap-2 w-full">
          {menus.map((menu) => (
            <MenuItem key={menu.href} {...menu} active={menu.href === "/homee"} />
          ))}
        </div>

        {/* 아래 메뉴: mt-auto로 맨 아래에 붙임 */}
        <div className="flex flex-col gap-2 w-full mt-auto pt-4">
          {bottomMenus.map((menu) => (
            <MenuItem key={menu.href} {...menu} />
          ))}
        </div>
      </nav>

      {/* 본문: navbar 너비(w-24)만큼 왼쪽 비움 */}
      <main className="ml-24 p-8">
        <div className="flex flex-wrap items-center gap-3">
          <h4 className="text-3xl font-semibold text-slate-900">
            PacketLab 패킷 실험실
          </h4>

          <span
            className="ml-auto flex items-center gap-1.5 rounded-md bg-slate-200 px-2 py-1 text-xs font-semibold text-slate-600"
          >
            {online ? <Wifi size={14} /> : <WifiOff size={14} />}
            {online ? "ESP32 연결됨 [2초 주기]" : "ESP32 연결 끊김"}
          </span>

          <span
            className="flex items-center gap-1.5 rounded-md bg-slate-200 px-2 py-1 text-xs font-semibold text-slate-600"
          >
            <Server size={14} />
            {lab.connected ? "서버 정상" : "서버 연결 안 됨"}
          </span>

          <span
            className="flex items-center gap-1.5 rounded-md bg-slate-200 px-2 py-1 text-xs font-semibold text-slate-600"
          >
            <ShieldCheck size={14} />
            방어 {level}단계
          </span>

          <span
            className="flex items-center gap-1.5 rounded-md bg-slate-200 px-2 py-1 text-xs font-semibold text-slate-600"
          >
            {st?.encrypted ? <Lock size={14} /> : <LockOpen size={14} />}
            {st?.encrypted ? "암호문 전송" : "평문 전송"}
          </span>
        </div>

        {/* 값 비교 카드 */}
        <section className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-4 rounded-2xl border border-slate-200 bg-white p-5">
          <ValueCard title="내 센서가 잰 값" icon={Thermometer} temp={mine?.temperature} humidity={mine?.humidity} />
          <ValueCard
            title="서버가 믿는 값"
            icon={Server}
            temp={believed?.temperature}
            humidity={believed?.humidity}
            danger={lab.compromised}
          />

          {/* 상태 박스 */}
          <div className={`rounded-xl p-5 ${status.box}`}>
            <div className="flex items-center gap-4">
              <div className={`h-12 w-12 shrink-0 rounded-full ring-8 ${status.dot}`} />
              <div>
                <p className={`text-xl font-bold ${status.head}`}>{status.title}</p>
                <p className={`text-sm ${status.sub}`}>{statusText}</p>
              </div>
            </div>

            <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-2">
              {legends.map((legend) => (
                <li key={legend.name} className="flex items-center gap-1.5 text-xs text-slate-700">
                  <span className={`h-3 w-3 rounded-full border border-slate-400 ${legend.color}`} />
                  {legend.name}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 방어 단계 */}
        <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
          {/* 제목 줄 */}
          <div className="flex flex-wrap items-center gap-2">
            <h5 className="text-lg font-bold text-slate-900">방어 단계</h5>
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-600">
              F05
            </span>
            <p className="ml-auto text-sm text-slate-600">바꾸면 다음 전송부터 적용</p>
          </div>

          {/* 단계 버튼 5개 */}
          <div className="mt-3 grid grid-cols-1 md:grid-cols-5 gap-2">
            {defenseSteps.map((step) => (
              <button
                key={step.level}
                type="button"
                onClick={() => setDefense(step.level).then(lab.refresh).catch(() => {})}
                className={`rounded-xl border py-2 text-sm cursor-pointer ${
                  step.level === level
                    ? "border-blue-700 bg-blue-700 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span className="block font-bold">{step.level}단계</span>
                <span className="block">{step.name}</span>
              </button>
            ))}
          </div>
        </section>
      </main>

      <div className="flex item-center ">

      </div>
    </div>
  );
}
