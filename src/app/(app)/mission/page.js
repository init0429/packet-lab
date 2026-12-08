"use client";

import Link from "next/link";
import { CircleCheck, Flag } from "lucide-react";
import PageHeader, { Chip } from "@/components/PageHeader";
import useAttackData from "@/hooks/useAttackData";
import { cell } from "@/lib/labels";

// 막혔다 = 시도는 했고 한 번도 성공하지 못함
const blocked = (stats, level, type) => {
  const c = cell(stats, level, type);
  return c.attempts > 0 && c.successes === 0;
};

const missions = [
  {
    id: 1,
    title: "토큰을 훔쳐 온도를 40도로 바꿔라",
    hint: "방어 1단계에서 도청으로 토큰을 확인한 뒤, 위조 공격으로 온도를 40도로 바꿔 보세요.",
    done: (stats) => cell(stats, 1, "forge").successes > 0,
    href: "/attack",
    link: "공격 콘솔",
  },
  {
    id: 2,
    title: "서명을 위조해 보기",
    hint: "방어 2단계로 올리고 위조를 시도해 보세요. 비밀 키가 없으면 막혀요.",
    done: (stats) => blocked(stats, 2, "forge"),
    href: "/defense",
    link: "방어 설정",
  },
  {
    id: 3,
    title: "옛 요청을 다시 보내 보기",
    hint: "방어 3단계에서 재전송을 시도해 보세요. 일회용 번호 때문에 막혀요.",
    done: (stats) => blocked(stats, 3, "replay"),
    href: "/defense",
    link: "방어 설정",
  },
  {
    id: 4,
    title: "암호화된 패킷 엿보기",
    hint: "방어 4단계에서 도청을 시도해 보세요. 암호문만 보여요.",
    done: (stats) => blocked(stats, 4, "sniff"),
    href: "/defense",
    link: "방어 설정",
  },
];

export default function Mission() {
  const { stats } = useAttackData();
  const doneCount = stats ? missions.filter((m) => m.done(stats)).length : 0;

  return (
    <main className="max-w-[1600px] p-8">
      <PageHeader title="미션">
        <Chip icon={Flag}>{stats ? `${doneCount} / ${missions.length} 달성` : "서버 연결 안 됨"}</Chip>
      </PageHeader>

      {/* 전체 진행 */}
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <h5 className="text-xl font-bold text-slate-900">전체 진행</h5>
          <span className="text-sm text-slate-600">{stats ? `${doneCount} / ${missions.length}` : "--"}</span>
        </div>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full bg-blue-700" style={{ width: `${(doneCount / missions.length) * 100}%` }} />
        </div>
      </section>

      {/* 미션 카드 */}
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        {missions.map((m) => {
          const done = stats ? m.done(stats) : false;
          return (
            <section key={m.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-2">
                <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-600">
                  미션 {m.id}
                </span>
                <span className={`ml-auto flex items-center gap-1 text-sm font-bold ${done ? "text-green-700" : "text-slate-400"}`}>
                  {done && <CircleCheck size={16} />}
                  {!stats ? "확인 불가" : done ? "달성" : "도전 중"}
                </span>
              </div>

              <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-base font-bold text-slate-900">{m.title}</p>
              <p className="mt-3 text-sm text-slate-600">{m.hint}</p>

              <Link href={m.href} className="mt-auto pt-4 text-sm text-blue-700 underline underline-offset-4">
                {m.link} →
              </Link>
            </section>
          );
        })}
      </div>
    </main>
  );
}
