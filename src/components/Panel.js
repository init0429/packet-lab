// 실험실 화면에서 쓰는 흰 상자와 제목 줄
import { attackOutcome } from "@/lib/labText";

export function PageTitle({ title, description, children }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div>
        <h4 className="text-3xl font-bold text-slate-900">{title}</h4>
        {description && <p className="mt-2 text-slate-600">{description}</p>}
      </div>
      {children && <div className="ml-auto flex flex-wrap justify-end gap-2">{children}</div>}
    </div>
  );
}

export function Panel({ title, code, aside, className = "", children }) {
  return (
    <section className={`flex flex-col rounded-2xl border border-slate-200 bg-white p-5 ${className}`}>
      {title && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h5 className="text-xl font-bold text-slate-900">{title}</h5>
          {code && (
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-600">
              {code}
            </span>
          )}
          {aside && <div className="ml-auto text-sm text-slate-600">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Badge({ children, tone = "slate" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    red: "bg-red-100 text-red-800",
    blue: "bg-blue-100 text-blue-800",
    green: "bg-green-100 text-green-800",
    amber: "bg-amber-100 text-amber-800",
  };
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ${tones[tone]}`}>
      {children}
    </span>
  );
}

// 공격 결과 배지: 성공은 빨강(공격자가 이김), 차단은 파랑(방어가 이김),
// 준비 안 됨은 노랑(엿볼 패킷이 없어 공격 자체를 못 함). attack을 넘기면 셋을 구분한다
export function ResultBadge({ success, attack }) {
  if (attack && attackOutcome(attack) === "not_ready") return <Badge tone="amber">준비 안 됨</Badge>;
  const ok = attack ? attack.success : success;
  return <Badge tone={ok ? "red" : "blue"}>{ok ? "성공" : "차단"}</Badge>;
}

export function Empty({ children }) {
  return <p className="py-6 text-center text-sm text-slate-400">{children}</p>;
}

export function CodeBlock({ children }) {
  return (
    <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-xl bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100">
      {children}
    </pre>
  );
}
