import { ATTACK_INFO, ATTACK_NAMES, ATTACK_TYPES, DEFENSE_INFO, defenseSteps } from "@/lib/labText";
import { Panel, PageTitle } from "@/components/Panel";

const leds = [
  { name: "초록", color: "bg-green-700", text: "일치: 서버가 내 센서 값을 그대로 믿고 있어요." },
  { name: "빨강 깜빡임", color: "bg-red-700", text: "위조당함: 서버가 내가 보내지 않은 값을 받아들였어요." },
  { name: "파랑 3회", color: "bg-blue-700", text: "방어 성공: 방금 들어온 공격을 서버가 거부했어요." },
  { name: "흰색 깜빡임", color: "bg-white", text: "통신 두절: 6초 넘게 ESP32의 전송이 없어요." },
];

const steps = [
  "라즈베리파이에서 server/run.sh로 백엔드를 켜요. 패킷까지 보려면 sudo로 실행해요.",
  "ESP32 전원을 켜면 2초마다 온도·습도를 서버로 보내요. 홈 화면 위쪽에 \"ESP32 연결됨\"이 떠야 해요.",
  "방어 0단계에서 공격 콘솔의 도청 → 위조 → 재전송을 차례로 실행해 봐요.",
  "방어 설정에서 단계를 하나 올리고 같은 공격을 다시 해 봐요. ESP32 펌웨어도 같은 단계로 맞춰야 해요.",
  "공격 기록의 결과표가 다 채워지면 미션을 확인해요.",
];

export default function HelpPage() {
  return (
    <>
      <PageTitle title="도움말" description="PacketLab은 센서 값이 네트워크를 지나는 동안 무슨 일이 생길 수 있는지 직접 해 보는 실험실이에요." />

      <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel title="실습 순서">
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-slate-700">
            {steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
        </Panel>

        <Panel title="ESP32 LED 색">
          <ul className="flex flex-col gap-3 text-sm text-slate-700">
            {leds.map((l) => (
              <li key={l.name} className="flex items-center gap-3">
                <span className={`h-4 w-4 shrink-0 rounded-full border border-slate-400 ${l.color}`} />
                <b className="w-24 shrink-0 text-slate-900">{l.name}</b>
                {l.text}
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="공격 세 가지">
          <dl className="flex flex-col gap-3 text-sm">
            {ATTACK_TYPES.map((t) => (
              <div key={t}>
                <dt className="font-bold text-slate-900">{ATTACK_NAMES[t]}</dt>
                <dd className="text-slate-600">{ATTACK_INFO[t]}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-xs text-slate-400">
            공격은 라즈베리파이 안의 실험실 서버(127.0.0.1)로만 보내져요. 다른 기기나 네트워크를 공격할 수 없게 코드에 고정돼 있어요.
          </p>
        </Panel>

        <Panel title="방어 다섯 단계">
          <dl className="flex flex-col gap-3 text-sm">
            {defenseSteps.map((s) => (
              <div key={s.level}>
                <dt className="font-bold text-slate-900">{s.level}단계 · {s.name}</dt>
                <dd className="text-slate-600">{DEFENSE_INFO[s.level].checks}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <Panel title="화면이 비어 있을 때" className="xl:col-span-2">
          <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-slate-700">
            <li>&quot;서버 연결 안 됨&quot;: 백엔드가 꺼져 있거나 주소가 달라요. 기본 주소는 이 화면을 연 컴퓨터의 8000번 포트예요. 다르면 <code className="font-mono">.env.local</code>에 <code className="font-mono">NEXT_PUBLIC_API_URL</code>을 적어요.</li>
            <li>&quot;ESP32 연결 끊김&quot;: ESP32가 같은 Wi-Fi에 있는지, 펌웨어의 서버 주소와 포트(8000)가 맞는지 확인해요. 하드웨어 없이 해 보려면 <code className="font-mono">server/scripts/fake_esp32.py</code>를 켜요.</li>
            <li>패킷이 안 보여요: 서버를 <code className="font-mono">sudo ./run.sh</code>로 켜고 <code className="font-mono">.env</code>의 CAPTURE_IFACE를 정해야 해요.</li>
          </ul>
        </Panel>
      </div>
    </>
  );
}
