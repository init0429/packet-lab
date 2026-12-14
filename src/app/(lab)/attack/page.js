"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Eye, Lightbulb, Pencil, RotateCcw, ShieldCheck } from "lucide-react";
import usePacketLab from "@/hooks/usePacketLab";
import { listAttacks, runAttack } from "@/lib/packetlab";
import {
  ATTACK_INFO,
  ATTACK_NAMES,
  DEFENSE_INFO,
  ERROR_INFO,
  defenseSteps,
  explainAttack,
  timeText,
} from "@/lib/labText";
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

const OUTCOME_STYLE = {
  success: "bg-red-50 text-red-900",
  blocked: "bg-blue-50 text-blue-900",
  not_ready: "bg-amber-50 text-amber-900",
};

// 결과를 보고 "왜?"와 "다음에 해 볼 것"을 풀어 주는 상자
function Explanation({ attack, prediction }) {
  const ex = explainAttack(attack);
  const d = attack.detail ?? {};
  const err = d.error_code && ERROR_INFO[d.error_code];
  const guessed = prediction && ex.outcome !== "not_ready";
  const hit = guessed && (prediction === "success") === attack.success;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
      <p className="flex items-center gap-2 font-bold text-slate-900">
        <Lightbulb size={16} className="text-amber-500" />
        왜 이런 결과가 나왔을까?
      </p>
      {guessed && (
        <p className={`font-semibold ${hit ? "text-green-700" : "text-slate-900"}`}>
          {hit
            ? "예상이 맞았어요! 이유도 맞게 생각했는지 아래 설명과 비교해 보세요."
            : `예상과 달랐어요. ${prediction === "success" ? "뚫릴" : "막힐"} 거라고 생각한 이유를 아래 설명과 비교해 보세요.`}
        </p>
      )}
      <p>{ex.why}</p>
      {err && (
        <p>
          서버가 보낸 오류 <b className="font-mono">{d.error_code}</b>({err.title}): {err.text}
        </p>
      )}
      {ex.mismatch && (
        <p className="text-amber-800">
          결과표의 기대값과 달라요. ESP32 펌웨어가 방어 설정과 같은 단계로 보내고 있는지, 단계를 바꾼 뒤 새 값이 한 번 들어왔는지
          확인해 보세요.
        </p>
      )}
      <p className="border-t border-slate-200 pt-3">
        <b className="text-slate-900">다음에 해 볼 것 </b>
        {ex.next}
      </p>
    </div>
  );
}

// 공격 한 번의 자세한 결과 (서버가 attacks.detail 에 담아 준 것)
function AttackDetail({ attack, prediction }) {
  const d = attack.detail ?? {};
  const outcome = explainAttack(attack).outcome;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-lg text-slate-900">{ATTACK_NAMES[attack.type]}</b>
        <ResultBadge attack={attack} />
        <Badge>{attack.defense_level}단계</Badge>
        {d.status && <Badge>HTTP {d.status}</Badge>}
        {d.error_code && <Badge tone="blue">{d.error_code}</Badge>}
        <span className="ml-auto text-sm text-slate-500">{timeText(attack.created_at)}</span>
      </div>
      <p className={`rounded-xl px-4 py-3 text-sm ${OUTCOME_STYLE[outcome]}`}>
        <b>서버 응답 </b>
        {attack.reason}
      </p>

      <Explanation attack={attack} prediction={prediction} />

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
      {d.original_body && d.original_body !== d.sent_body && (
        <div>
          <p className="mb-2 text-sm font-semibold text-slate-700">바꾸기 전 본문 (엿본 원래 값)</p>
          <CodeBlock>{d.original_body}</CodeBlock>
        </div>
      )}
      {d.sent_headers && (
        <div>
          <p className="mb-2 text-sm font-semibold text-slate-700">
            보낸 요청{attack.type === "forge" ? " (헤더는 엿본 그대로, 본문만 바꿈)" : " (엿본 요청 그대로)"}
          </p>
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
      {d.origin === "rebuilt" && (
        <p className="text-xs text-slate-400">
          ESP32는 실제로 {d.device_level}단계로 보내고 있어서, 같은 측정값으로 &quot;내 단계({attack.defense_level}단계)였다면
          ESP32가 보냈을 요청&quot;을 서버가 다시 만들어 재료로 썼어요. 판정은 내 단계 기준이에요.
        </p>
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
  // 실행 전에 적어 둔 예상. "단계-공격" 키로 두어 단계를 바꾸면 자연히 새로 예상하게 된다
  const [predictions, setPredictions] = useState({});
  const [resultPrediction, setResultPrediction] = useState(null);

  const level = lab.state?.defense_level ?? 0;
  const lastId = lab.state?.last_attack?.id;

  useEffect(() => {
    listAttacks(10).then(setRecords).catch(() => {});
  }, [lastId]);

  async function handleAttack(type) {
    setRunning(type);
    setError("");
    setResultPrediction(predictions[`${level}-${type}`] ?? null);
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

      <div className="mt-6 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm">
        <p className="font-bold text-slate-900">지금 {level}단계 서버가 확인하는 것</p>
        <p className="mt-1 text-slate-700">{DEFENSE_INFO[level].checks}</p>
        <p className="mt-1 text-slate-500">약점·특징: {DEFENSE_INFO[level].weakness}</p>
        <p className="mt-2 text-slate-500">
          실행하기 전에 각 공격이 뚫릴지 막힐지 먼저 예상해 보세요. 결과가 나오면 예상과 비교해 알려 줘요.
        </p>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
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
              <div className="mb-3 flex items-center gap-2 text-sm">
                <span className="font-semibold text-slate-700">내 예상</span>
                {[
                  ["success", "뚫린다"],
                  ["blocked", "막힌다"],
                ].map(([value, label]) => {
                  const key = `${level}-${type}`;
                  const on = predictions[key] === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setPredictions((p) => ({ ...p, [key]: on ? undefined : value }))}
                      className={`rounded-full border px-3 py-1 cursor-pointer ${
                        on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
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
            <AttackDetail attack={result} prediction={resultPrediction} />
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
                    onClick={() => {
                      setResult(r);
                      setResultPrediction(null);
                    }}
                    className="flex w-full items-center gap-3 py-2.5 text-left text-sm cursor-pointer hover:bg-slate-50"
                  >
                    <span className="w-24 whitespace-nowrap text-slate-500">{timeText(r.created_at)}</span>
                    <span className="flex-1 text-slate-800">
                      {ATTACK_NAMES[r.type]} · {r.defense_level}단계
                    </span>
                    <ResultBadge attack={r} />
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
