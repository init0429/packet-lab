import Link from "next/link";
import { Layers, House, Zap, Shield, ChartColumn, Flag, CircleHelp, User, Wifi, Server, ShieldCheck, Thermometer } from "lucide-react";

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
  { name: "암호화 없음", color: "bg-amber-400" },
  { name: "통신 두절", color: "bg-white" },
];

const defenseSteps = [
  { level: 0, name: "없음" },
  { level: 1, name: "고정 토큰" },
  { level: 2, name: "서명 HMAC" },
  { level: 3, name: "서명+일회용 번호" },
  { level: 4, name: "TLS 암호화" },
];

function ValueCard({ title, icon: Icon, temp, humidity, danger }) {
  return (
    <div
      className={`rounded-xl border p-5 ${danger ? "border-red-700" : "border-slate-300"}`}
    >
      <p className="flex items-center gap-2 text-sm text-slate-600">
        <Icon size={16} />
        {title}
      </p>
      <p className="mt-2 font-mono text-4xl font-bold text-slate-900">{temp}°C</p>
      <p className="mt-2 text-sm text-slate-600">습도 {humidity}%</p>
    </div>
  );
}

export default function Home() {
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
            <Wifi size={14} />
            ESP32 연결됨 [2초 주기]
          </span>

          <span
            className="flex items-center gap-1.5 rounded-md bg-slate-200 px-2 py-1 text-xs font-semibold text-slate-600"
          >
            <Server size={14} />
            서버 정상
          </span>

          <span
            className="flex items-center gap-1.5 rounded-md bg-slate-200 px-2 py-1 text-xs font-semibold text-slate-600"
          >
            <ShieldCheck size={14} />
            방어 1단계
          </span>
        </div>

        {/* 값 비교 카드 */}
        <section className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-4 rounded-2xl border border-slate-200 bg-white p-5">
          <ValueCard title="내 센서가 잰 값" icon={Thermometer} temp="24.3" humidity={51} />
          <ValueCard title="서버가 믿는 값" icon={Server} temp="40.0" humidity={51} danger />

          {/* 상태 박스 */}
          <div className="rounded-xl bg-red-50 p-5">
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 shrink-0 rounded-full bg-red-600 ring-8 ring-red-200" />
              <div>
                <p className="text-xl font-bold text-red-900">위조당함</p>
                <p className="text-sm text-red-800">LED 빨강 깜빡임 · 두 값의 차이 15.7°C</p>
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
                className={`rounded-xl border py-2 text-sm cursor-pointer ${
                  step.level === 1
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
