"use client";

import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import usePacketLab from "@/hooks/usePacketLab";
import { getAdminKey, getHealth, resetAll, resetLab, setAdminKey, setDefense, setDeviceLevel } from "@/lib/packetlab";
import { ATTACK_NAMES, ATTACK_TYPES, DEFENSE_INFO, EXPECTED, WHY, defenseSteps } from "@/lib/labText";
import { Badge, PageTitle, Panel } from "@/components/Panel";

export default function DefensePage() {
  const lab = usePacketLab();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const level = lab.state?.defense_level ?? 0;
  const deviceLevel = lab.state?.device_level ?? level;
  // 로그인 기능이 켜져 있으면 학생마다 자기 실습 환경(단계·기록)을 가진다. ESP32 전송은 공용
  const perStudent = Boolean(lab.state?.per_student);
  const lastError = lab.state?.device?.last_error;
  const [adminRequired, setAdminRequired] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [hasKey, setHasKey] = useState(false);

  useEffect(() => {
    getHealth()
      .then((h) => {
        setAdminRequired(Boolean(h?.admin_required));
        setHasKey(Boolean(getAdminKey()));
      })
      .catch(() => {});
  }, []);

  function saveKey(e) {
    e.preventDefault();
    setAdminKey(keyInput.trim());
    setHasKey(Boolean(keyInput.trim()));
    setKeyInput("");
    setError("");
  }

  function clearKey() {
    setAdminKey("");
    setHasKey(false);
  }

  async function act(fn) {
    setBusy(true);
    setError("");
    try {
      await fn();
      await lab.refresh();
    } catch (e) {
      if (e.code === "ADMIN_REQUIRED") setAdminRequired(true);
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function handleReset() {
    const msg = perStudent
      ? "내 방어 단계를 0으로 돌리고 내 공격 기록을 지울까요? 다른 친구의 실습과 ESP32에는 영향이 없어요."
      : "방어를 0단계로 돌리고 공격 기록을 모두 지울까요? 측정값과 패킷은 남아요.";
    if (!window.confirm(msg)) return;
    act(resetLab);
  }

  function handleResetAll() {
    if (!window.confirm("ESP32와 모든 학생의 방어 단계를 0으로 돌리고 모든 학생의 공격 기록을 지울까요?")) return;
    act(resetAll);
  }

  const adminKeyForm = (
    <form onSubmit={saveKey} className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
      <span className="font-semibold">관리자 키</span>
      {hasKey ? (
        <>
          <span>이 브라우저에 저장돼 있어요.</span>
          <button type="button" onClick={clearKey} className="rounded-full border border-slate-300 bg-white px-3 py-1 cursor-pointer hover:bg-slate-50">
            지우기
          </button>
        </>
      ) : (
        <>
          <span>{perStudent ? "ESP32 단계 변경·전체 초기화" : "단계를 바꾸거나 초기화"}하려면 서버의 ADMIN_KEY를 입력하세요.</span>
          <input
            type="password"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            autoComplete="off"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1"
          />
          <button type="submit" className="rounded-full bg-blue-700 px-3 py-1 font-semibold text-white cursor-pointer hover:bg-blue-800">
            저장
          </button>
        </>
      )}
    </form>
  );

  return (
    <>
      <PageTitle
        title={perStudent ? "내 방어 단계" : "방어 설정"}
        description={
          perStudent
            ? `내 실습에만 적용돼요. 다른 친구의 단계와 기록은 그대로예요. ESP32는 하나라 실제로는 ${deviceLevel}단계로 보내고, 내 단계가 다르면 서버가 같은 측정값으로 "내 단계였다면 ESP32가 보냈을 요청"을 다시 만들어 공격 재료로 써요.`
            : "단계를 바꾸면 ESP32의 다음 전송부터 적용돼요. 펌웨어도 같은 단계로 보내야 해요."
        }
      >
        <button
          type="button"
          disabled={busy}
          onClick={handleReset}
          className="flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 cursor-pointer hover:bg-slate-100 disabled:opacity-50"
        >
          <RotateCcw size={14} />
          {perStudent ? "내 실습 초기화" : "시연 전 초기화"}
        </button>
      </PageTitle>

      {!perStudent && adminRequired && <div className="mt-4 rounded-xl bg-slate-100 px-4 py-3">{adminKeyForm}</div>}

      {error && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900">변경 실패: {error}</p>}
      {!perStudent && lastError && (
        <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          ESP32의 마지막 요청이 <b className="font-mono">{lastError}</b>로 거부됐어요. 단계를 막 바꿨다면 한 번은 정상이고,
          계속되면 펌웨어의 단계·토큰·비밀 키를 확인하세요.
        </p>
      )}

      <div className="mt-6 flex flex-col gap-3">
        {defenseSteps.map((step) => {
          const active = step.level === level;
          const info = DEFENSE_INFO[step.level];
          return (
            <Panel key={step.level} className={active ? "border-blue-700 ring-2 ring-blue-700" : ""}>
              <div className="flex flex-wrap items-center gap-4">
                <div className="w-40">
                  <p className="text-2xl font-bold text-slate-900">{step.level}단계</p>
                  <p className="text-slate-700">{step.name}</p>
                </div>

                <div className="min-w-64 flex-1 text-sm">
                  <p className="text-slate-800">{info.checks}</p>
                  <p className="mt-1 text-slate-500">{info.weakness}</p>
                </div>

                <div className="flex gap-2">
                  {ATTACK_TYPES.map((t) => (
                    <div key={t} className="flex w-16 flex-col items-center gap-1 text-xs text-slate-600">
                      {ATTACK_NAMES[t]}
                      <Badge tone={EXPECTED[step.level][t] ? "red" : "blue"}>
                        {EXPECTED[step.level][t] ? "뚫림" : "막음"}
                      </Badge>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={busy || active}
                  onClick={() => act(() => setDefense(step.level))}
                  className={`w-28 rounded-xl px-4 py-3 font-semibold ${
                    active
                      ? "bg-blue-700 text-white"
                      : "border border-slate-300 bg-white text-slate-700 cursor-pointer hover:bg-slate-100"
                  } disabled:cursor-default`}
                >
                  {active ? "적용 중" : "이 단계로"}
                </button>
              </div>

              <details className="mt-3 text-sm">
                <summary className="cursor-pointer font-semibold text-slate-600 hover:text-slate-900">
                  왜 뚫리고 왜 막힐까요?
                </summary>
                <ul className="mt-2 flex flex-col gap-1.5 text-slate-700">
                  {ATTACK_TYPES.map((t) => (
                    <li key={t}>
                      <b className={EXPECTED[step.level][t] ? "text-red-800" : "text-blue-800"}>{ATTACK_NAMES[t]}</b>{" "}
                      {WHY[step.level][t]}
                    </li>
                  ))}
                </ul>
              </details>
            </Panel>
          );
        })}
      </div>

      {perStudent && (
        <details className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
          <summary className="cursor-pointer font-semibold text-slate-700">선생님용: 실제 ESP32 전송 단계 · 전체 초기화</summary>
          <p className="mt-3 text-sm text-slate-600">
            ESP32는 지금 <b>{deviceLevel}단계</b>로 보내고 있어요. 바꾸면 펌웨어가 다음 전송부터 따라요. 학생의 실습 단계는 바뀌지 않아요.
            {!adminRequired && " (서버에 ADMIN_KEY가 없어 로그인한 누구나 바꿀 수 있어요.)"}
          </p>
          {adminRequired && <div className="mt-3">{adminKeyForm}</div>}
          {lastError && (
            <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              ESP32의 마지막 요청이 <b className="font-mono">{lastError}</b>로 거부됐어요. 단계를 막 바꿨다면 한 번은 정상이고,
              계속되면 펌웨어의 단계·토큰·비밀 키를 확인하세요.
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {defenseSteps.map((step) => (
              <button
                key={step.level}
                type="button"
                disabled={busy || step.level === deviceLevel}
                onClick={() => act(() => setDeviceLevel(step.level))}
                className={`rounded-xl px-3 py-2 text-sm font-semibold ${
                  step.level === deviceLevel
                    ? "bg-slate-800 text-white"
                    : "border border-slate-300 bg-white text-slate-700 cursor-pointer hover:bg-slate-100"
                } disabled:cursor-default`}
              >
                ESP32 {step.level}단계
              </button>
            ))}
            <button
              type="button"
              disabled={busy}
              onClick={handleResetAll}
              className="ml-auto flex items-center gap-1.5 rounded-full border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 cursor-pointer hover:bg-red-50 disabled:opacity-50"
            >
              <RotateCcw size={14} />
              전체 초기화
            </button>
          </div>
        </details>
      )}

      <p className="mt-4 text-xs text-slate-400">
        뚫림·막음은 서버의 자동 시험(server/scripts/selftest.py)이 확인하는 기대 결과예요. 4단계는 Caddy(HTTPS)를 켜야 실제로 동작해요.
      </p>
    </>
  );
}
