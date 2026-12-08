"use client";

import { useState } from "react";
import { Eye, Pencil, RotateCcw, ShieldCheck } from "lucide-react";
import PageHeader, { Chip } from "@/components/PageHeader";
import useAttackData from "@/hooks/useAttackData";
import { runAttack } from "@/lib/packetlab";
import { ATTACK_INFO, ATTACK_NAMES, ATTACK_TYPES, DEFENSE_LEVELS, fmtTime } from "@/lib/labels";

const icons = { sniff: Eye, forge: Pencil, replay: RotateCcw };
const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none focus:border-blue-700 focus:ring-4 focus:ring-blue-100";

export default function Attack() {
  const { lab, attacks } = useAttackData(8);
  const level = lab.state?.defense_level ?? 0;

  const [type, setType] = useState("forge");
  const [temperature, setTemperature] = useState("40");
  const [humidity, setHumidity] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  async function handleRun() {
    setError("");
    const options = {};
    if (type === "forge") {
      if (temperature.trim() === "" || Number.isNaN(Number(temperature))) {
        setError("온도를 숫자로 입력해 주세요.");
        return;
      }
      options.temperature = Number(temperature);
      if (humidity.trim() !== "") {
        if (Number.isNaN(Number(humidity))) {
          setError("습도를 숫자로 입력해 주세요.");
          return;
        }
        options.humidity = Number(humidity);
      }
    }

    setRunning(true);
    try {
      setResult(await runAttack(type, options));
      await lab.refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setRunning(false);
    }
  }

  return (
    <main className="max-w-[1600px] p-8">
      <PageHeader title="공격 콘솔">
        <Chip icon={ShieldCheck}>방어 {level}단계 · {DEFENSE_LEVELS[level].name}</Chip>
      </PageHeader>

      <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-[1.2fr_1fr]">
        {/* 공격 설정 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h5 className="text-xl font-bold text-slate-900">공격 고르기</h5>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            {ATTACK_TYPES.map((t) => {
              const Icon = icons[t];
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  className={`flex flex-col items-center gap-2 rounded-xl border py-5 text-base cursor-pointer ${
                    t === type
                      ? "border-red-600 bg-red-50 text-red-900"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Icon size={26} />
                  <span className="font-bold">{ATTACK_NAMES[t]}</span>
                </button>
              );
            })}
          </div>

          <p className="mt-4 text-sm text-slate-600">{ATTACK_INFO[type]}</p>

          {type === "forge" && (
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <label className="flex flex-col gap-2 text-sm font-semibold text-slate-700">
                가짜 온도 (°C)
                <input className={inputClass} inputMode="decimal" value={temperature} onChange={(e) => setTemperature(e.target.value)} />
              </label>
              <label className="flex flex-col gap-2 text-sm font-semibold text-slate-700">
                가짜 습도 (%) · 비우면 그대로
                <input className={inputClass} inputMode="decimal" placeholder="비워 두기" value={humidity} onChange={(e) => setHumidity(e.target.value)} />
              </label>
            </div>
          )}

          <button
            type="button"
            disabled={running}
            onClick={handleRun}
            className="mt-5 w-full rounded-xl bg-red-700 py-3.5 text-lg font-semibold text-white cursor-pointer hover:bg-red-800 disabled:cursor-wait disabled:opacity-50"
          >
            {running ? "실행 중..." : `${ATTACK_NAMES[type]} 공격 실행`}
          </button>

          {error && <p className="mt-3 text-sm font-bold text-red-700">{error}</p>}
        </section>

        {/* 결과 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h5 className="text-xl font-bold text-slate-900">실행 결과</h5>

          {result ? (
            <>
              <p className={`mt-4 text-2xl font-bold ${result.success ? "text-red-700" : "text-blue-700"}`}>
                {ATTACK_NAMES[result.type]} {result.success ? "성공" : "차단"}
                <span className="ml-2 text-sm font-normal text-slate-600">방어 {result.defense_level}단계</span>
              </p>
              <p className="mt-2 text-sm text-slate-700">{result.reason}</p>
              {result.detail && (
                <pre className="mt-4 max-h-[260px] overflow-auto whitespace-pre-wrap break-all rounded-xl bg-slate-100 p-4 font-mono text-xs text-slate-800">
                  {JSON.stringify(result.detail, null, 2)}
                </pre>
              )}
            </>
          ) : (
            <p className="mt-4 text-sm text-slate-500">공격을 실행하면 결과가 여기에 나와요.</p>
          )}
        </section>
      </div>

      {/* 최근 공격 */}
      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h5 className="text-xl font-bold text-slate-900">최근 공격</h5>
        <ul className="mt-4 flex flex-col gap-2 text-sm text-slate-700">
          {(attacks ?? []).length === 0 && <li className="text-slate-500">아직 실행한 공격이 없어요.</li>}
          {(attacks ?? []).map((a) => (
            <li key={a.id} className="flex items-center gap-3 rounded-xl border border-slate-200 px-4 py-2.5">
              <span className="text-slate-500">{fmtTime(a.created_at)}</span>
              <span className="font-bold text-slate-900">{ATTACK_NAMES[a.type]}</span>
              <span>{a.defense_level}단계</span>
              <b className={`ml-auto ${a.success ? "text-red-700" : "text-blue-700"}`}>{a.success ? "성공" : "차단"}</b>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
