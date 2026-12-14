"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Eye, Pencil, RotateCcw, ShieldCheck } from "lucide-react";
import usePacketLab from "@/hooks/usePacketLab";
import { listAttacks, runAttack } from "@/lib/packetlab";
import { ATTACK_INFO, ATTACK_NAMES, defenseSteps, timeText } from "@/lib/labText";
import { Badge, CodeBlock, Empty, PageTitle, Panel, ResultBadge } from "@/components/Panel";

const attackCards = [
  { type: "sniff", icon: Eye },
  { type: "forge", icon: Pencil },
  { type: "replay", icon: RotateCcw },
];

const headerText = (headers) =>
  Object.entries(headers ?? {})
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");

// 공격 한 번의 자세한 결과 (서버가 attacks.detail 에 담아 준 것)
function AttackDetail({ attack }) {
  const d = attack.detail ?? {};
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-lg text-slate-900">{ATTACK_NAMES[attack.type]}</b>
        <ResultBadge success={attack.success} />
        <Badge>{attack.defense_level}단계</Badge>
        {d.status && <Badge>HTTP {d.status}</Badge>}
        {d.error_code && <Badge tone="blue">{d.error_code}</Badge>}
        <span className="ml-auto text-sm text-slate-500">{timeText(attack.created_at)}</span>
      </div>
      <p className={`rounded-xl px-4 py-3 text-sm ${attack.success ? "bg-red-50 text-red-900" : "bg-blue-50 text-blue-900"}`}>
        {attack.reason}
      </p>

      {d.headers && (
        <div>
          <p className="mb-2 text-sm font-semibold text-slate-700">엿본 헤더</p>
          <CodeBlock>{headerText(d.headers)}</CodeBlock>
        </div>
      )}
      {d.body && (
        <div>
          <p className="mb-2 text-sm font-semibold text-slate-700">엿본 본문</p>
          <CodeBlock>{d.body}</CodeBlock>
        </div>
      )}
      {d.sent_headers && (
        <div>
          <p className="mb-2 text-sm font-semibold text-slate-700">보낸 요청</p>
          <CodeBlock>
            {"POST /api/readings\n" + headerText(d.sent_headers) + "\n\n" + (d.sent_body ?? "")}
          </CodeBlock>
        </div>
      )}
      {d.preview_hex && (
        <div>
          <p className="mb-2 text-sm font-semibold text-slate-700">잡힌 암호문 앞부분 ({d.total_bytes}B)</p>
          <CodeBlock>{d.preview_hex.match(/.{1,2}/g).join(" ")}</CodeBlock>
        </div>
      )}
      {d.origin === "server_log" && (
        <p className="text-xs text-slate-400">
          패킷 캡처가 꺼져 있어 서버가 받은 마지막 ESP32 요청을 재료로 썼어요.
        </p>
      )}
    </div>
  );
}

export default function AttackPage() {
  const lab = usePacketLab();
  const [temperature, setTemperature] = useState(40);
  const [humidity, setHumidity] = useState("");
  const [running, setRunning] = useState(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [records, setRecords] = useState([]);

  const level = lab.state?.defense_level ?? 0;
  const lastId = lab.state?.last_attack?.id;

  useEffect(() => {
    listAttacks(10).then(setRecords).catch(() => {});
  }, [lastId]);

  async function handleAttack(type) {
    setRunning(type);
    setError("");
    try {
      // 칸을 비우면 원래 값을 그대로 둔다 (null이면 서버가 엿본 값을 쓴다)
      const options = { temperature: temperature === "" ? null : Number(temperature) };
      if (humidity !== "") options.humidity = Number(humidity);
      setResult(await runAttack(type, options));
      await lab.refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setRunning(null);
    }
  }

  return (
    <>
      <PageTitle title="공격 콘솔" description="엿보고, 바꾸고, 다시 보내 보세요. 공격은 이 실험실 서버로만 갑니다.">
        <span className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-600">
          <ShieldCheck size={14} />
          지금 방어 {level}단계 · {defenseSteps[level].name}
        </span>
      </PageTitle>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        {attackCards.map(({ type, icon: Icon }) => (
          <Panel key={type} title={ATTACK_NAMES[type]} code={type}>
            <p className="text-sm text-slate-600">{ATTACK_INFO[type]}</p>

            {type === "forge" && (
              <div className="mt-4 grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-sm font-semibold text-slate-700">
                  바꿀 온도 (°C)
                  <input
                    type="number"
                    step="0.1"
                    value={temperature}
                    placeholder="그대로"
                    onChange={(e) => setTemperature(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 font-mono font-normal"
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm font-semibold text-slate-700">
                  바꿀 습도 (%)
                  <input
                    type="number"
                    step="1"
                    value={humidity}
                    placeholder="그대로"
                    onChange={(e) => setHumidity(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 font-mono font-normal"
                  />
                </label>
              </div>
            )}

            <div className="mt-auto pt-4">
              <button
                type="button"
                disabled={running !== null}
                onClick={() => handleAttack(type)}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 py-4 text-base font-semibold text-red-900 cursor-pointer hover:bg-red-100 disabled:cursor-wait disabled:opacity-50"
              >
                <Icon size={22} />
                {running === type ? "실행 중..." : `${ATTACK_NAMES[type]} 실행`}
              </button>
            </div>
          </Panel>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Panel title="결과" code="F04">
          {error ? (
            <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900">실행 실패: {error}</p>
          ) : result ? (
            <AttackDetail attack={result} />
          ) : (
            <Empty>공격을 실행하면 엿본 내용과 서버의 응답이 여기에 나와요.</Empty>
          )}
        </Panel>

        <Panel title="최근 공격" aside={<Link href="/history" className="text-blue-700 underline underline-offset-4">전체 기록 →</Link>}>
          {records.length === 0 ? (
            <Empty>아직 공격 기록이 없어요.</Empty>
          ) : (
            <ul className="flex flex-col divide-y divide-slate-100">
              {records.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => setResult(r)}
                    className="flex w-full items-center gap-3 py-2.5 text-left text-sm cursor-pointer hover:bg-slate-50"
                  >
                    <span className="w-24 whitespace-nowrap text-slate-500">{timeText(r.created_at)}</span>
                    <span className="flex-1 text-slate-800">
                      {ATTACK_NAMES[r.type]} · {r.defense_level}단계
                    </span>
                    <ResultBadge success={r.success} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
