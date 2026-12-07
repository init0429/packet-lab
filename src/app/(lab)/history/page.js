"use client";

import { useEffect, useState } from "react";
import usePacketLab from "@/hooks/usePacketLab";
import { getHistory, getStats, listAttacks } from "@/lib/packetlab";
import { ATTACK_NAMES, ATTACK_TYPES, EXPECTED, defenseSteps, fmt, timeText } from "@/lib/labText";
import { Badge, CodeBlock, Empty, PageTitle, Panel, ResultBadge } from "@/components/Panel";

const RANGES = [
  { seconds: 60, name: "1분" },
  { seconds: 300, name: "5분" },
  { seconds: 1800, name: "30분" },
];

// 온도 그래프. 공격으로 들어간 점은 빨간 점으로 표시
function TempChart({ points }) {
  if (points.length < 2) return <Empty>그래프를 그릴 측정값이 아직 부족해요.</Empty>;
  const W = 800, H = 220, P = 32;
  const temps = points.map((p) => p.temperature);
  const lo = Math.floor(Math.min(...temps) - 1), hi = Math.ceil(Math.max(...temps) + 1);
  const t0 = points[0].received_at, t1 = points.at(-1).received_at || t0 + 1;
  const x = (t) => P + ((t - t0) / Math.max(t1 - t0, 1)) * (W - P * 2);
  const y = (v) => H - P - ((v - lo) / Math.max(hi - lo, 1)) * (H - P * 2);

  const device = points.filter((p) => p.source === "device");
  const line = device.map((p, i) => `${i ? "L" : "M"}${x(p.received_at).toFixed(1)},${y(p.temperature).toFixed(1)}`).join(" ");
  const attacks = points.filter((p) => p.source === "attack");

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="온도 변화 그래프">
      {[lo, (lo + hi) / 2, hi].map((v) => (
        <g key={v}>
          <line x1={P} x2={W - P} y1={y(v)} y2={y(v)} className="stroke-slate-200" />
          <text x={4} y={y(v) + 4} className="fill-slate-400 text-[11px]">{v.toFixed(0)}°</text>
        </g>
      ))}
      <path d={line} fill="none" className="stroke-blue-700" strokeWidth={2} />
      {attacks.map((p) => (
        <g key={p.id}>
          <circle cx={x(p.received_at)} cy={y(p.temperature)} r={6} className="fill-red-600 stroke-white" strokeWidth={2} />
          <title>{`${ATTACK_NAMES[p.attack_type] ?? "공격"} ${fmt(p.temperature, 1)}°C (${timeText(p.received_at)})`}</title>
        </g>
      ))}
    </svg>
  );
}

export default function HistoryPage() {
  const lab = usePacketLab();
  const [stats, setStats] = useState(null);
  const [records, setRecords] = useState([]);
  const [points, setPoints] = useState([]);
  const [range, setRange] = useState(300);
  const [open, setOpen] = useState(null);

  const lastId = lab.state?.last_attack?.id;
  const lastReading = lab.state?.believed_reading?.id;

  useEffect(() => {
    getStats().then(setStats).catch(() => {});
    listAttacks(100).then(setRecords).catch(() => {});
  }, [lastId]);

  useEffect(() => {
    getHistory(range).then(setPoints).catch(() => {});
  }, [range, lastReading]);

  return (
    <>
      <PageTitle title="공격 기록" description="단계마다 어떤 공격이 통했는지 모아서 봐요." />

      <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.2fr]">
        <Panel
          title="공격 × 방어 결과표"
          code="F08"
          aside={stats?.header_ratio != null && <>전송 중 포장 비율 {Math.round(stats.header_ratio * 100)}%</>}
        >
          <table className="w-full text-center text-sm">
            <thead>
              <tr className="text-slate-500">
                <th className="py-2 text-left font-semibold">단계</th>
                {ATTACK_TYPES.map((t) => <th key={t} className="py-2 font-semibold">{ATTACK_NAMES[t]}</th>)}
              </tr>
            </thead>
            <tbody>
              {defenseSteps.map((step) => (
                <tr key={step.level} className="border-t border-slate-100">
                  <td className="py-3 text-left">
                    <b className="text-slate-900">{step.level}</b> <span className="text-slate-500">{step.name}</span>
                  </td>
                  {ATTACK_TYPES.map((t) => {
                    const c = stats?.by_level?.[step.level]?.[t];
                    const tried = c?.attempts > 0;
                    return (
                      <td key={t} className="py-3">
                        {tried ? (
                          <span className="flex flex-col items-center gap-1">
                            <ResultBadge success={c.successes > 0} />
                            <span className="text-xs text-slate-400">{c.successes}/{c.attempts}</span>
                          </span>
                        ) : (
                          <span className="text-xs text-slate-300">
                            안 해 봄
                            <span className="block">(예상 {EXPECTED[step.level][t] ? "성공" : "차단"})</span>
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel
          title="온도 변화"
          aside={
            <div className="flex gap-1">
              {RANGES.map((r) => (
                <button
                  key={r.seconds}
                  type="button"
                  onClick={() => setRange(r.seconds)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer ${
                    range === r.seconds ? "bg-blue-700 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {r.name}
                </button>
              ))}
            </div>
          }
        >
          <TempChart points={points} />
          <p className="mt-2 flex gap-4 text-xs text-slate-500">
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-blue-700" />ESP32가 보낸 값</span>
            <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-red-600" />공격으로 들어간 값</span>
          </p>
        </Panel>
      </div>

      <Panel title="전체 기록" aside={`${records.length}건`} className="mt-4">
        {records.length === 0 ? (
          <Empty>아직 공격 기록이 없어요.</Empty>
        ) : (
          <ul className="flex flex-col divide-y divide-slate-100">
            {records.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => setOpen(open === r.id ? null : r.id)}
                  className="flex w-full flex-wrap items-center gap-3 py-3 text-left text-sm cursor-pointer hover:bg-slate-50"
                >
                  <span className="w-24 whitespace-nowrap text-slate-500">{timeText(r.created_at)}</span>
                  <span className="w-16 font-semibold text-slate-900">{ATTACK_NAMES[r.type]}</span>
                  <Badge>{r.defense_level}단계</Badge>
                  <ResultBadge success={r.success} />
                  {r.user_name && <span className="whitespace-nowrap text-slate-500">{r.user_name}</span>}
                  <span className="min-w-0 flex-1 truncate text-slate-600">{r.reason}</span>
                </button>
                {open === r.id && r.detail && (
                  <div className="pb-4">
                    <CodeBlock>{JSON.stringify(r.detail, null, 2)}</CodeBlock>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
