"use client";

import { ShieldCheck } from "lucide-react";
import PageHeader, { Chip } from "@/components/PageHeader";
import useAttackData from "@/hooks/useAttackData";
import { setDefense } from "@/lib/packetlab";
import { ATTACK_NAMES, ATTACK_TYPES, DEFENSE_LEVELS, WORKS_AT, cell } from "@/lib/labels";

export default function Defense() {
  const { lab, stats } = useAttackData();
  const level = lab.state?.defense_level ?? 0;

  return (
    <main className="max-w-[1600px] p-8">
      <PageHeader title="방어 설정">
        <Chip icon={ShieldCheck}>방어 {level}단계 · {DEFENSE_LEVELS[level].name}</Chip>
      </PageHeader>

      {/* 단계 고르기 */}
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h5 className="text-xl font-bold text-slate-900">방어 단계</h5>
          <p className="ml-auto text-sm text-slate-600">바꾸면 다음 전송부터 적용</p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
          {DEFENSE_LEVELS.map((step) => {
            const active = step.level === level;
            return (
              <button
                key={step.level}
                type="button"
                onClick={() => setDefense(step.level).then(lab.refresh).catch(() => {})}
                className={`flex flex-col gap-2 rounded-xl border p-4 text-left cursor-pointer ${
                  active
                    ? "border-blue-700 bg-blue-700 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span className="text-xl font-bold">{step.level}단계</span>
                <span className="text-base font-semibold">{step.name}</span>
                <span className={`text-sm ${active ? "text-blue-100" : "text-slate-600"}`}>{step.desc}</span>

                <span className="mt-auto flex flex-wrap gap-1.5 pt-2">
                  {ATTACK_TYPES.map((t) => {
                    const works = WORKS_AT[t].includes(step.level);
                    return (
                      <span
                        key={t}
                        className={`rounded px-2 py-0.5 text-xs font-bold ${
                          works ? "bg-red-100 text-red-900" : "bg-green-100 text-green-900"
                        }`}
                      >
                        {ATTACK_NAMES[t]} {works ? "통함" : "막힘"}
                      </span>
                    );
                  })}
                </span>
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-slate-400">통함·막힘 표시는 설계상 예상이에요. 실제 결과는 아래 표에서 확인해요.</p>
      </section>

      {/* 실제 결과표 */}
      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h5 className="text-xl font-bold text-slate-900">실제 결과표</h5>
        <p className="mt-1 text-sm text-slate-600">내가 실행한 공격의 성공 횟수 / 시도 횟수예요.</p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[480px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-600">
                <th className="py-2 pr-4 font-semibold">방어 단계</th>
                {ATTACK_TYPES.map((t) => (
                  <th key={t} className="py-2 pr-4 font-semibold">{ATTACK_NAMES[t]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {DEFENSE_LEVELS.map((step) => (
                <tr key={step.level} className={`border-b border-slate-100 ${step.level === level ? "bg-blue-50" : ""}`}>
                  <td className="py-3 pr-4 font-bold text-slate-900">
                    {step.level}단계 <span className="font-normal text-slate-600">{step.name}</span>
                  </td>
                  {ATTACK_TYPES.map((t) => {
                    const c = cell(stats, step.level, t);
                    return (
                      <td key={t} className="py-3 pr-4">
                        {c.attempts === 0 ? (
                          <span className="text-slate-400">-</span>
                        ) : (
                          <span className={`font-bold ${c.successes > 0 ? "text-red-700" : "text-blue-700"}`}>
                            {c.successes} / {c.attempts}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
