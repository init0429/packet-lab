"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Wifi, WifiOff, Server, ShieldCheck, Thermometer, Lock, LockOpen, Eye, Pencil, RotateCcw } from "lucide-react";
import usePacketLab from "@/hooks/usePacketLab";
import { ATTACK_NAMES, defenseSteps, fmt } from "@/lib/labText";
import { getLatestPacket, listAttacks, runAttack, setDefense } from "@/lib/packetlab";

const legends = [
  { name: "일치", color: "bg-green-700" },
  { name: "위조당함", color: "bg-red-700" },
  { name: "방어 성공", color: "bg-blue-700" },
  { name: "통신 두절", color: "bg-white" },
];

// 공격 빠른 실행 버튼 3개
const quickAttacks = [
  { type: "sniff", icon: Eye },
  { type: "forge", icon: Pencil },
  { type: "replay", icon: RotateCcw },
];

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
      <p className="mt-2 font-mono text-5xl font-bold text-slate-900">{fmt(temp, 1)}°C</p>
      <p className="mt-2 text-sm text-slate-600">습도 {fmt(humidity, 0)}%</p>
    </div>
  );
}

// 패킷 요약 막대: key는 서버가 보내는 layers 이름
const packetLayers = [
  { key: "ethernet", name: "이더넷", color: "bg-slate-200" },
  { key: "ip", name: "IP", color: "bg-blue-100" },
  { key: "tcp", name: "TCP", color: "bg-blue-200" },
  { key: "http_header", name: "HTTP 헤더", color: "bg-blue-300 flex-1" },
  { key: "body", name: "본문", color: "bg-amber-300" },
  { key: "tls", name: "TLS 암호문", color: "bg-violet-300 flex-1" },
];

// 캡처한 패킷이 아직 없을 때 보여 줄 예시 값
const samplePacket = { layers: { ethernet: 14, ip: 20, tcp: 20, http_header: 139, body: 34 } };

function PacketSummary({ packet }) {
  const { layers } = packet ?? samplePacket;
  const total = Object.values(layers).reduce((sum, bytes) => sum + bytes, 0);

  return (
    <section className="flex min-h-[240px] flex-col rounded-2xl border border-slate-200 bg-white p-5">
      {/* 제목 줄 */}
      <div className="flex flex-wrap items-center gap-2">
        <h5 className="text-xl font-bold text-slate-900">패킷 요약</h5>
        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-600">
          F02
        </span>
        <Link href="/packets" className="ml-auto text-sm text-blue-700 underline underline-offset-4">
          패킷 보기 →
        </Link>
      </div>

      {/* 계층별 크기 */}
      <div className="mt-4 flex flex-wrap gap-1">
        {packetLayers
          .filter((layer) => layer.key in layers)
          .map((layer) => (
            <span
              key={layer.key}
              className={`whitespace-nowrap rounded-lg px-2 py-4 text-center text-xs text-slate-800 ${layer.color}`}
            >
              {layer.name} {layers[layer.key]}B
            </span>
          ))}
      </div>

      <p className="mt-4 text-sm text-slate-600">
        {"tls" in layers ? (
          <>전체 {total}B, 측정값은 <b className="text-slate-900">암호화</b>되어 읽을 수 없어요.</>
        ) : (
          <>전체 {total}B 중 측정값은 <b className="text-slate-900">{layers.body}B</b>뿐이에요.</>
        )}
      </p>
      {!packet && <p className="mt-auto pt-2 text-xs text-slate-400">캡처한 패킷이 없어 예시 값을 보여 줘요.</p>}
    </section>
  );
}

// 서버에서 기록을 못 받았을 때 보여 줄 예시 기록
const sampleRecords = [
  { id: 1, type: "forge", defense_level: 1, success: true },
  { id: 2, type: "forge", defense_level: 2, success: false },
];

export default function Home() {
  const lab = usePacketLab();
  const [savedPacket, setSavedPacket] = useState(null);
  const [running, setRunning] = useState(false);
  const [attackError, setAttackError] = useState("");
  const [defenseError, setDefenseError] = useState("");

  // 공격 버튼을 누르면 서버에 실행을 요청하고, 끝나면 상태를 다시 불러온다
  async function handleAttack(type) {
    setRunning(true);
    setAttackError("");
    try {
      await runAttack(type);
      await lab.refresh();
    } catch (error) {
      setAttackError(error.message);
    } finally {
      setRunning(false);
    }
  }

  // 처음 한 번은 서버에 저장된 마지막 패킷을 불러오고, 이후에는 실시간 패킷을 쓴다
  useEffect(() => {
    getLatestPacket().then(setSavedPacket).catch(() => {});
  }, []);

  const st = lab.state;
  const level = st?.defense_level ?? 0;
  const online = Boolean(st?.device?.online);

  const mine = st?.device_reading;
  // 위조 값은 ESP32가 2초 뒤 덮어쓰므로, 공격 직후 몇 초 동안은 공격으로 들어간 값을 보여 준다
  const believed = lab.compromised ? st?.incident?.reading : st?.believed_reading;

  const last = st?.last_attack;

  // 공격 기록: 새 공격이 생길 때마다 최근 2개를 다시 불러온다
  const [records, setRecords] = useState(null);
  const lastId = last?.id;
  useEffect(() => {
    listAttacks(2).then(setRecords).catch(() => {});
  }, [lastId]);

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
    <>
        <div className="flex flex-wrap items-center gap-3">
          <h4 className="text-3xl font-bold text-slate-900">
            PacketLab 패킷 실험실
          </h4>

          <div className="ml-auto flex flex-wrap justify-end gap-2">
            <span
              className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-600"
            >
              {online ? <Wifi size={14} /> : <WifiOff size={14} />}
              {online ? "ESP32 연결됨 [2초 주기]" : "ESP32 연결 끊김"}
            </span>

            <span
              className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-600"
            >
              <Server size={14} />
              {lab.connected ? "서버 정상" : "서버 연결 안 됨"}
            </span>

            <span
              className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-600"
            >
              <ShieldCheck size={14} />
              방어 {level}단계
            </span>

            <span
              className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-600"
            >
              {st?.encrypted ? <Lock size={14} /> : <LockOpen size={14} />}
              {st?.encrypted ? "암호문 전송" : "평문 전송"}
            </span>
          </div>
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
          <div className={`flex flex-col justify-center rounded-xl p-5 ${status.box}`}>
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
        <section className="mt-4 min-h-[220px] flex flex-col rounded-2xl border border-slate-200 bg-white p-5">
          {/* 제목 줄 */}
          <div className="flex flex-wrap items-center gap-2">
            <h5 className="text-xl font-bold text-slate-900">방어 단계</h5>
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-600">
              F05
            </span>
            <p className="ml-auto text-sm text-slate-600">
              {lab.state?.per_student ? `내 실습에만 적용 · ESP32는 ${lab.state?.device_level ?? 0}단계로 전송` : "바꾸면 다음 전송부터 적용"}
            </p>
          </div>

          {/* 단계 버튼 5개 */}
          <div className="mt-4 flex-1 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {defenseSteps.map((step) => (
              <button
                key={step.level}
                type="button"
                onClick={() =>
                  setDefense(step.level)
                    .then(() => {
                      setDefenseError("");
                      return lab.refresh();
                    })
                    .catch((e) => setDefenseError(e.message))
                }
                className={`break-keep rounded-xl border px-2 py-4 text-base cursor-pointer ${
                  step.level === level
                    ? "border-blue-700 bg-blue-700 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span className="block text-xl font-bold">{step.level}단계</span>
                <span className="block">{step.name}</span>
              </button>
            ))}
          </div>
          {defenseError && (
            <p className="mt-3 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-900">
              변경 실패: {defenseError}{" "}
              <Link href="/defense" className="underline underline-offset-4">방어 설정 →</Link>
            </p>
          )}
        </section>

        {/* 아래 줄: 박스를 옆으로 나란히 */}
        <div className="mt-4 grid grid-cols-1 xl:grid-cols-[1.2fr_1fr_1fr] gap-4">
          {/* 패킷 요약 */}
          <PacketSummary packet={lab.lastPacket ?? savedPacket} />

          {/* 공격 빠른 실행 */}
          <section className="flex min-h-[240px] flex-col rounded-2xl border border-slate-200 bg-white p-5">
            {/* 제목 줄 */}
            <div className="flex flex-wrap items-center gap-2">
              <h5 className="text-xl font-bold text-slate-900">공격 빠른 실행</h5>
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-600">
                F04
              </span>
              <Link href="/attack" className="ml-auto text-sm text-blue-700 underline underline-offset-4">
                공격 콘솔 →
              </Link>
            </div>

            {/* 공격 버튼 3개 */}
            <div className="mt-4 grid flex-1 grid-cols-3 gap-3">
              {quickAttacks.map(({ type, icon: Icon }) => (
                <button
                  key={type}
                  type="button"
                  disabled={running}
                  onClick={() => handleAttack(type)}
                  className="flex flex-col items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 py-4 text-base text-red-900 cursor-pointer hover:bg-red-100 disabled:cursor-wait disabled:opacity-50"
                >
                  <Icon size={24} />
                  {ATTACK_NAMES[type]}
                </button>
              ))}
            </div>

            {/* 마지막 결과 */}
            <p className="mt-4 text-sm text-red-900">
              {attackError ? (
                <>실행 실패: {attackError}</>
              ) : running ? (
                "공격 실행 중..."
              ) : last ? (
                <>
                  마지막 결과: <b>{ATTACK_NAMES[last.type]} {last.success ? "성공" : "차단"}</b> ({last.defense_level}단계)
                </>
              ) : (
                <span className="text-slate-500">아직 실행한 공격이 없어요.</span>
              )}
            </p>
          </section>

          {/* 미션 · 기록 */}
          <section className="flex min-h-[240px] flex-col rounded-2xl border border-slate-200 bg-white p-5">
            {/* 제목 줄 */}
            <div className="flex flex-wrap items-center gap-2">
              <h5 className="text-xl font-bold text-slate-900">미션 · 기록</h5>
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-600">
                F07·F08
              </span>
              <Link href="/mission" className="ml-auto text-sm text-blue-700 underline underline-offset-4">
                미션 →
              </Link>
            </div>

            {/* 미션 문구 */}
            <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-bold text-slate-900">
              토큰을 훔쳐 온도를 40도로 바꿔라
            </p>

            {/* 최근 공격 기록 */}
            <ul className="mt-4 flex flex-col gap-3 text-sm text-slate-700">
              {(records ?? sampleRecords).map((record) => (
                <li key={record.id} className="flex justify-between gap-2">
                  <span>{ATTACK_NAMES[record.type]} · {record.defense_level}단계</span>
                  <b className="text-slate-900">{record.success ? "성공" : "차단"}</b>
                </li>
              ))}
            </ul>
            {records === null && <p className="mt-auto pt-2 text-xs text-slate-400">서버 기록이 없어 예시 값을 보여 줘요.</p>}
            {records?.length === 0 && <p className="text-sm text-slate-500">아직 공격 기록이 없어요.</p>}
          </section>
        </div>
    </>
  );
}
