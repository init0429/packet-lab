"use client";

import { useEffect, useState } from "react";
import { User, Flag, Swords, CircleCheck, ShieldCheck } from "lucide-react";
import { getStats } from "@/lib/packetlab";

const levelNames = ["없음", "고정 토큰", "서명 HMAC", "서명+일회용 번호", "TLS 암호화"];
const attackTypes = ["sniff", "forge", "replay"];

// 서버가 준 단계별 표(by_level)에서 단계마다 시도/성공 횟수를 더한다
function summarize(stats) {
  if (!stats) return null;
  const levels = levelNames.map((name, level) => {
    const row = stats.by_level?.[level] ?? {};
    const attempts = attackTypes.reduce((sum, t) => sum + (row[t]?.attempts ?? 0), 0);
    const successes = attackTypes.reduce((sum, t) => sum + (row[t]?.successes ?? 0), 0);
    return { level, name, attempts, successes, blocked: attempts - successes };
  });
  const attempts = levels.reduce((sum, l) => sum + l.attempts, 0);
  const successes = levels.reduce((sum, l) => sum + l.successes, 0);
  // 미션: 방어 1단계(고정 토큰)에서 위조에 성공하면 달성
  const missionDone = (stats.by_level?.[1]?.forge?.successes ?? 0) > 0;
  return { levels, attempts, successes, blocked: attempts - successes, missionDone };
}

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

export default function Account() {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    getStats().then(setStats).catch(() => {});
  }, []);

  const sum = summarize(stats);
  const show = (v) => (sum ? v : "--");

  return (
    <main className="max-w-[1600px] p-8">
      {/* 제목 줄 */}
      <div className="flex flex-wrap items-center gap-3">
        <h4 className="text-3xl font-bold text-slate-900">내 계정</h4>

        <span className="ml-auto flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-600">
          <ShieldCheck size={14} />
          {sum ? "진행 상황 불러옴" : "서버 연결 안 됨"}
        </span>
      </div>

      {/* 프로필 */}
      <section className="mt-6 flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue-700 text-white">
          <User size={28} />
        </div>
        <div>
          <p className="text-xl font-bold text-slate-900">PacketLab 사용자</p>
          <p className="text-sm text-slate-600">로그인 정보는 아직 연결 전이라 이름과 이메일은 표시되지 않아요.</p>
        </div>
      </section>

      {/* 진행 요약 */}
      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h5 className="text-xl font-bold text-slate-900">내 진행 상황</h5>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <StatCard title="실행한 공격" icon={Swords} value={show(sum?.attempts)} />
          <StatCard title="공격 성공" icon={CircleCheck} value={show(sum?.successes)} />
          <StatCard title="방어로 차단" icon={ShieldCheck} value={show(sum?.blocked)} />
        </div>
      </section>

      {/* 미션 + 단계별 */}
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.6fr]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h5 className="text-xl font-bold text-slate-900">미션</h5>

          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-bold text-slate-900">
            토큰을 훔쳐 온도를 40도로 바꿔라
          </p>

          <p
            className={`mt-4 flex items-center gap-2 text-base font-bold ${
              sum?.missionDone ? "text-green-700" : "text-slate-500"
            }`}
          >
            <Flag size={18} />
            {!sum ? "상태를 불러오지 못했어요" : sum.missionDone ? "달성했어요" : "아직 도전 중이에요"}
          </p>
          <p className="mt-1 text-xs text-slate-400">방어 1단계에서 위조에 성공하면 달성돼요.</p>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h5 className="text-xl font-bold text-slate-900">방어 단계별 결과</h5>

          <ul className="mt-4 flex flex-col gap-4">
            {(sum?.levels ?? levelNames.map((name, level) => ({ level, name, attempts: 0, successes: 0, blocked: 0 }))).map((l) => (
              <li key={l.level}>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-bold text-slate-900">
                    {l.level}단계 <span className="font-normal text-slate-600">{l.name}</span>
                  </span>
                  <span className="text-slate-600">
                    {sum && l.attempts > 0 ? `성공 ${l.successes} · 차단 ${l.blocked}` : "기록 없음"}
                  </span>
                </div>

                {/* 막대: 빨강 = 공격 성공, 파랑 = 차단 */}
                <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-slate-100">
                  {l.attempts > 0 && (
                    <>
                      <div className="bg-red-600" style={{ width: `${(l.successes / l.attempts) * 100}%` }} />
                      <div className="bg-blue-700" style={{ width: `${(l.blocked / l.attempts) * 100}%` }} />
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
