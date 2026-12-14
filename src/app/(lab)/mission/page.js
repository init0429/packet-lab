"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CircleCheck, Circle, Lightbulb, PartyPopper } from "lucide-react";
import usePacketLab from "@/hooks/usePacketLab";
import { listAttacks, listMyAttacks, setDefense } from "@/lib/packetlab";
import { authEnabled } from "@/lib/supabase";
import { ATTACK_NAMES, attackOutcome } from "@/lib/labText";
import { PageTitle, Panel } from "@/components/Panel";

const sentTemp = (a) => {
  try {
    return JSON.parse(a.detail?.sent_body ?? "{}").temperature;
  } catch {
    return undefined;
  }
};

const blocked = (a) => attackOutcome(a) === "blocked";

// 공격 기록으로 완료 여부를 판단한다. 시연 전 초기화를 하면 기록이 지워져 다시 시작된다
// "막히는지 확인하라" 미션은 서버가 실제로 거부한 경우만 인정한다 (재료가 없어 못 한 건 제외)
const MISSIONS = [
  {
    level: 0,
    title: "엿보기: ESP32가 보내는 온도를 읽어라",
    goal: "암호화하지 않은 통신은 누구나 읽을 수 있다는 것을 확인해요.",
    hints: ["공격 콘솔에서 도청을 실행해 보세요.", "결과의 '엿본 본문'에서 temperature 값을 찾아 홈 화면의 온도와 비교해 보세요."],
    takeaway: "평문 패킷은 같은 네트워크에 있는 누구나 읽을 수 있어요.",
    question: "학교 Wi-Fi에서 로그인 비밀번호가 평문으로 오간다면 어떤 일이 생길까요?",
    attack: "sniff",
    done: (a) => a.type === "sniff" && a.defense_level === 0 && a.success,
  },
  {
    level: 0,
    title: "서버가 믿는 온도를 40도로 바꿔라",
    goal: "보낸 사람을 확인하지 않는 서버가 왜 위험한지 알아봐요.",
    hints: ["위조 카드의 '바꿀 온도'에 40을 넣고 실행하세요.", "실행한 뒤 홈 화면의 '서버가 믿는 값'이 바뀌었는지 확인해 보세요."],
    takeaway: "서버가 아무것도 확인하지 않으면 누구든 가짜 값을 넣을 수 있어요.",
    question: "이 온도 센서가 화재 경보와 연결돼 있다면 위조는 어떤 피해를 줄까요?",
    attack: "forge",
    done: (a) => a.type === "forge" && a.defense_level === 0 && a.success && sentTemp(a) === 40,
  },
  {
    level: 1,
    title: "토큰을 훔쳐 온도를 40도로 바꿔라",
    goal: "평문으로 보낸 비밀은 더 이상 비밀이 아니라는 것을 확인해요.",
    hints: [
      "먼저 도청해서 헤더에 x-device-token이 보이는지 확인해 보세요.",
      "위조 공격은 엿본 헤더를 그대로 복사해 보내요. 토큰도 함께요. 온도는 40으로 두세요.",
    ],
    takeaway: "토큰은 '누가 보냈는지'만 확인해요. 평문으로 오가면 훔쳐서 그대로 쓸 수 있어요.",
    question: "토큰이 있는데도 위조가 통했어요. 무엇을 더 확인해야 막을 수 있을까요?",
    attack: "forge",
    done: (a) => a.type === "forge" && a.defense_level === 1 && a.success && sentTemp(a) === 40,
  },
  {
    level: 2,
    title: "서명이 있으면 위조가 막히는지 확인하라",
    goal: "HMAC 서명이 내용 변조를 어떻게 잡아내는지 알아봐요.",
    hints: ["2단계에서 위조를 실행해 보세요.", "결과의 오류 코드 BAD_SIGNATURE 설명을 읽어 보세요. 서버는 무엇과 무엇을 비교했을까요?"],
    takeaway: "서명은 비밀 키가 없으면 만들 수 없어서, 본문을 바꾸면 바로 들켜요.",
    question: "서명이 있어도 도청은 여전히 성공해요. 왜 그럴까요?",
    attack: "forge",
    done: (a) => a.type === "forge" && a.defense_level === 2 && blocked(a),
  },
  {
    level: 2,
    title: "서명을 건드리지 않고 옛날 값을 다시 밀어 넣어라",
    goal: "서명만으로는 '언제' 보낸 요청인지 알 수 없다는 것을 확인해요.",
    hints: ["재전송은 엿본 요청을 한 글자도 바꾸지 않아요.", "본문과 서명이 그대로라면 서버는 이 요청을 진짜와 구별할 수 있을까요?"],
    takeaway: "내용이 맞아도 옛날 요청일 수 있어요. 서명만으로는 재전송을 막지 못해요.",
    question: "어제 보낸 '문 열어' 명령이 오늘 다시 들어온다면 어떤 일이 생길까요?",
    attack: "replay",
    done: (a) => a.type === "replay" && a.defense_level === 2 && a.success,
  },
  {
    level: 3,
    title: "일회용 번호가 재전송을 막는지 확인하라",
    goal: "시각(timestamp)과 일회용 번호(nonce)가 재전송을 막는 원리를 알아봐요.",
    hints: ["3단계에서 재전송을 실행해 보세요.", "보낸 요청의 x-timestamp, x-nonce 헤더와 오류 코드(NONCE_REUSED 또는 STALE)를 확인해 보세요."],
    takeaway: "서버가 쓴 번호를 기억하고 오래된 요청을 버리면, 같은 요청은 두 번 통하지 않아요.",
    question: "3단계에서도 도청은 성공해요. 아직 지키지 못한 것은 무엇일까요?",
    attack: "replay",
    done: (a) => a.type === "replay" && a.defense_level === 3 && blocked(a),
  },
  {
    level: 4,
    title: "암호화되면 도청해도 읽을 수 없음을 확인하라",
    goal: "TLS 암호화가 도청을 어떻게 막는지 확인해요.",
    hints: ["4단계는 라즈베리파이에서 Caddy(HTTPS)가 켜져 있어야 해요.", "도청 결과의 암호문 바이트를 3단계에서 엿본 평문과 비교해 보세요."],
    takeaway: "TLS는 내용을 숨기고, 서명과 일회용 번호는 내용이 바뀌거나 다시 쓰이는 걸 막아요. 함께 써야 안전해요.",
    question: "웹 브라우저 주소창의 자물쇠 표시는 무엇을 뜻할까요?",
    attack: "sniff",
    done: (a) => a.type === "sniff" && a.defense_level === 4 && blocked(a),
  },
];

export default function MissionPage() {
  const lab = usePacketLab();
  const [records, setRecords] = useState([]);
  const [error, setError] = useState("");
  const [hintsShown, setHintsShown] = useState({});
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
  const current = results.indexOf(false); // 지금 할 미션 (다 했으면 -1)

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

      {doneCount === MISSIONS.length && (
        <Panel className="mt-6 border-green-300 bg-green-50">
          <p className="flex items-center gap-2 text-lg font-bold text-green-900">
            <PartyPopper size={22} />
            모든 미션을 마쳤어요!
          </p>
          <p className="mt-2 text-sm text-slate-700">
            정리해 볼까요? 토큰은 &apos;누가&apos;를, HMAC 서명은 &apos;무엇이 바뀌지 않았는지&apos;를, 시각과 일회용 번호는 &apos;언제, 몇 번&apos;을,
            TLS는 &apos;누가 볼 수 있는지&apos;를 지켜요. 하나만으로는 부족하고 여러 방어를 겹쳐야 안전해요.
          </p>
        </Panel>
      )}

      <ol className="mt-6 flex flex-col gap-3">
        {MISSIONS.map((m, i) => {
          const done = results[i];
          const isCurrent = i === current;
          const shown = hintsShown[i] ?? 0;
          return (
            <li key={m.title}>
              <Panel className={done ? "border-green-300 bg-green-50" : isCurrent ? "border-blue-700 ring-2 ring-blue-700" : ""}>
                <div className="flex flex-wrap items-center gap-4">
                  {done ? (
                    <CircleCheck size={32} className="shrink-0 text-green-600" />
                  ) : (
                    <Circle size={32} className="shrink-0 text-slate-300" />
                  )}
                  <div className="min-w-64 flex-1">
                    <p className="text-xs font-bold text-slate-500">
                      미션 {i + 1} · 방어 {m.level}단계 · {ATTACK_NAMES[m.attack]}
                      {isCurrent && <span className="ml-2 text-blue-700">지금 할 미션</span>}
                    </p>
                    <p className="mt-1 text-lg font-bold text-slate-900">{m.title}</p>
                    <p className="mt-1 text-sm text-slate-600">목표: {m.goal}</p>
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

                {done ? (
                  <div className="mt-3 flex flex-col gap-1 border-t border-green-200 pt-3 text-sm">
                    <p className="text-green-900">
                      <b>정리 </b>
                      {m.takeaway}
                    </p>
                    <p className="text-slate-700">
                      <b>생각해 보기 </b>
                      {m.question}
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-col gap-1.5 text-sm">
                    {m.hints.slice(0, shown).map((h, n) => (
                      <p key={h} className="flex gap-2 text-slate-700">
                        <Lightbulb size={16} className="mt-0.5 shrink-0 text-amber-500" />
                        <span>
                          <b>힌트 {n + 1}</b> {h}
                        </span>
                      </p>
                    ))}
                    {shown < m.hints.length && (
                      <button
                        type="button"
                        onClick={() => setHintsShown((s) => ({ ...s, [i]: shown + 1 }))}
                        className="self-start text-slate-500 underline underline-offset-4 cursor-pointer hover:text-slate-800"
                      >
                        {shown === 0 ? "막히면 힌트 보기" : "힌트 하나 더 보기"}
                      </button>
                    )}
                  </div>
                )}
              </Panel>
            </li>
          );
        })}
      </ol>

      <p className="mt-4 text-xs text-slate-400">완료 여부는 {authEnabled ? "내" : "실험실 전체"} 공격 기록으로 판단해요. 방어 설정의 &quot;{authEnabled ? "내 실습 초기화" : "시연 전 초기화"}&quot;를 누르면 처음부터 다시 시작해요.</p>
    </>
  );
}
