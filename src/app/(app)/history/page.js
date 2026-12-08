"use client";

import { useState } from "react";
import { CircleCheck, ShieldCheck, Swords } from "lucide-react";
import PageHeader, { Chip } from "@/components/PageHeader";
import useAttackData from "@/hooks/useAttackData";
import { ATTACK_NAMES, ATTACK_TYPES, fmtTime } from "@/lib/labels";

function StatCard({ title, icon: Icon, value }) {
  return (
    <div className="rounded-xl border border-slate-300 p-5">
      <p className="flex items-center gap-2 text-sm text-slate-600">
        <Icon size={16} />
        {title}
      </p>
      <p className="mt-2 font-mono text-4xl font-bold text-slate-900">{value}</p>
    </div>
  );
}

export default function History() {
  const { stats, attacks } = useAttackData(100);
  const [filter, setFilter] = useState("all");

  const all = attacks ?? [];
  const rows = filter === "all" ? all : all.filter((a) => a.type === filter);
  const successes = all.filter((a) => a.success).length;
  const show = (v) => (attacks ? v : "--");

  return (
    <main className="max-w-[1600px] p-8">
      <PageHeader title="공격 기록">
        <Chip>{attacks ? `최근 ${all.length}건` : "서버 연결 안 됨"}</Chip>
      </PageHeader>

      {/* 요약 */}
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <StatCard title="실행한 공격" icon={Swords} value={show(all.length)} />
          <StatCard title="공격 성공" icon={CircleCheck} value={show(successes)} />
          <StatCard title="방어로 차단" icon={ShieldCheck} value={show(all.length - successes)} />
        </div>
      </section>

      {/* 기록 목록 */}
      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h5 className="text-xl font-bold text-slate-900">기록</h5>

          <div className="ml-auto flex flex-wrap gap-2">
            {["all", ...ATTACK_TYPES].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilter(t)}
                className={`rounded-full border px-3 py-1 text-sm font-semibold cursor-pointer ${
                  filter === t
                    ? "border-blue-700 bg-blue-700 text-white"
                    : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                {t === "all" ? "전체" : ATTACK_NAMES[t]}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-slate-600">
                <th className="py-2 pr-4 font-semibold">시각</th>
                <th className="py-2 pr-4 font-semibold">공격</th>
                <th className="py-2 pr-4 font-semibold">방어 단계</th>
                <th className="py-2 pr-4 font-semibold">결과</th>
                <th className="py-2 font-semibold">이유</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id} className="border-b border-slate-100 align-top">
                  <td className="py-3 pr-4 text-slate-500">{fmtTime(a.created_at)}</td>
                  <td className="py-3 pr-4 font-bold text-slate-900">{ATTACK_NAMES[a.type]}</td>
                  <td className="py-3 pr-4 text-slate-700">{a.defense_level}단계</td>
                  <td className={`py-3 pr-4 font-bold ${a.success ? "text-red-700" : "text-blue-700"}`}>
                    {a.success ? "성공" : "차단"}
                  </td>
                  <td className="py-3 text-slate-600">{a.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {rows.length === 0 && (
            <p className="py-6 text-center text-sm text-slate-500">
              {attacks ? "해당하는 기록이 없어요." : "서버(8000번)에 연결되지 않았어요."}
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
