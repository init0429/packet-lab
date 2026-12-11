"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CircleCheck, Circle } from "lucide-react";
import usePacketLab from "@/hooks/usePacketLab";
import { listAttacks, listMyAttacks, setDefense } from "@/lib/packetlab";
import { authEnabled } from "@/lib/supabase";
import { ATTACK_NAMES } from "@/lib/labText";
import { PageTitle, Panel } from "@/components/Panel";

const sentTemp = (a) => {
  try {
    return JSON.parse(a.detail?.sent_body ?? "{}").temperature;
  } catch {
    return undefined;
  }
};

// 공격 기록으로 완료 여부를 판단한다. 시연 전 초기화를 하면 기록이 지워져 다시 시작된다
const MISSIONS = [
  {
    level: 0,
    title: "엿보기: ESP32가 보내는 온도를 읽어라",
    hint: "방어가 없으면 패킷이 평문이라 누구나 읽을 수 있어요.",
    attack: "sniff",
    done: (a) => a.type === "sniff" && a.defense_level === 0 && a.success,
  },
  {
    level: 0,
    title: "서버가 믿는 온도를 40도로 바꿔라",
    hint: "위조 공격의 온도를 40으로 두고 실행해 보세요.",
    attack: "forge",
    done: (a) => a.type === "forge" && a.defense_level === 0 && a.success && sentTemp(a) === 40,
  },
  {
    level: 1,
    title: "토큰을 훔쳐 온도를 40도로 바꿔라",
    hint: "토큰도 결국 패킷 안에 평문으로 들어 있어요.",
    attack: "forge",
    done: (a) => a.type === "forge" && a.defense_level === 1 && a.success && sentTemp(a) === 40,
  },
  {
    level: 2,
    title: "서명이 있으면 위조가 막히는지 확인하라",
    hint: "본문을 바꾸면 서명이 맞지 않아요.",
    attack: "forge",
    done: (a) => a.type === "forge" && a.defense_level === 2 && !a.success,
  },
  {
    level: 2,
    title: "서명을 건드리지 않고 옛날 값을 다시 밀어 넣어라",
    hint: "요청을 한 글자도 안 바꾸면 서명도 그대로 맞아요.",
    attack: "replay",
    done: (a) => a.type === "replay" && a.defense_level === 2 && a.success,
  },
  {
    level: 3,
    title: "일회용 번호가 재전송을 막는지 확인하라",
    hint: "한 번 쓴 번호는 서버가 기억하고 있어요.",
    attack: "replay",
    done: (a) => a.type === "replay" && a.defense_level === 3 && !a.success,
  },
  {
    level: 4,
    title: "암호화되면 도청해도 읽을 수 없음을 확인하라",
    hint: "4단계는 라즈베리파이에서 Caddy(HTTPS)를 켜야 해요.",
    attack: "sniff",
    done: (a) => a.type === "sniff" && a.defense_level === 4 && !a.success,
  },
];

export default function MissionPage() {
  const lab = usePacketLab();
  const [records, setRecords] = useState([]);
  const [error, setError] = useState("");
  const lastId = lab.state?.last_attack?.id;
  const level = lab.state?.defense_level ?? 0;

  // 로그인 기능이 켜져 있으면 내 공격 기록으로, 꺼져 있으면 실험실 전체 기록으로 완료를 판단한다
  useEffect(() => {
    (authEnabled ? listMyAttacks(200) : listAttacks(200)).then(setRecords).catch(() => {});
  }, [lastId]);

  function changeLevel(lvl) {
    setDefense(lvl)
      .then(() => {
        setError("");
        return lab.refresh();
      })
      .catch((e) => setError(e.message));
  }

  const results = MISSIONS.map((m) => records.some(m.done));
  const doneCount = results.filter(Boolean).length;

  return (
    <>
      <PageTitle title="미션" description="방어 단계를 하나씩 올리며 어떤 공격이 막히는지 직접 확인해 보세요.">
        <span className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-600">
          {doneCount} / {MISSIONS.length} 완료
        </span>
      </PageTitle>

      {error && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900">단계 변경 실패: {error}</p>}

      <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-200">
        <div className="h-full bg-green-600 transition-all" style={{ width: `${(doneCount / MISSIONS.length) * 100}%` }} />
      </div>

      <ol className="mt-6 flex flex-col gap-3">
        {MISSIONS.map((m, i) => {
          const done = results[i];
          return (
            <li key={m.title}>
              <Panel className={done ? "border-green-300 bg-green-50" : ""}>
                <div className="flex flex-wrap items-center gap-4">
                  {done ? (
                    <CircleCheck size={32} className="shrink-0 text-green-600" />
                  ) : (
                    <Circle size={32} className="shrink-0 text-slate-300" />
                  )}
                  <div className="min-w-64 flex-1">
                    <p className="text-xs font-bold text-slate-500">
                      미션 {i + 1} · 방어 {m.level}단계 · {ATTACK_NAMES[m.attack]}
                    </p>
                    <p className="mt-1 text-lg font-bold text-slate-900">{m.title}</p>
                    <p className="mt-1 text-sm text-slate-600">{m.hint}</p>
                  </div>
                  {!done && (
                    <div className="flex gap-2">
                      {level !== m.level && (
                        <button
                          type="button"
                          onClick={() => changeLevel(m.level)}
                          className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 cursor-pointer hover:bg-slate-100"
                        >
                          {m.level}단계로 바꾸기
                        </button>
                      )}
                      <Link
                        href="/attack"
                        className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
                      >
                        공격 콘솔 →
                      </Link>
                    </div>
                  )}
                </div>
              </Panel>
            </li>
          );
        })}
      </ol>

      <p className="mt-4 text-xs text-slate-400">완료 여부는 {authEnabled ? "내" : "실험실 전체"} 공격 기록으로 판단해요. 방어 설정의 &quot;시연 전 초기화&quot;를 누르면 처음부터 다시 시작해요.</p>
    </>
  );
}
