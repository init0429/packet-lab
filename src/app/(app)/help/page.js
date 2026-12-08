import { House, Layers, Zap, Shield, ChartColumn, Flag, Eye, Pencil, RotateCcw, CircleHelp } from "lucide-react";

const guides = [
  { title: "홈", icon: House, text: "내 센서 값과 서버가 믿는 값을 비교하고, 방어 단계를 바꿀 수 있어요." },
  { title: "패킷 보기", icon: Layers, text: "ESP32가 보낸 패킷이 이더넷, IP, TCP, 본문으로 어떻게 나뉘는지 봐요." },
  { title: "공격 콘솔", icon: Zap, text: "도청, 위조, 재전송 공격을 직접 실행해 볼 수 있어요." },
  { title: "방어 설정", icon: Shield, text: "방어 단계(0~4단계)를 올리면서 공격이 막히는지 확인해요." },
  { title: "공격 기록", icon: ChartColumn, text: "지금까지 실행한 공격과 성공·차단 결과를 모아 봐요." },
  { title: "미션", icon: Flag, text: "토큰을 훔쳐 온도를 40도로 바꾸는 미션에 도전해요." },
];

const terms = [
  { name: "도청", icon: Eye, text: "오가는 패킷을 몰래 엿보는 공격이에요." },
  { name: "위조", icon: Pencil, text: "훔친 정보로 가짜 온도 값을 만들어 보내는 공격이에요." },
  { name: "재전송", icon: RotateCcw, text: "예전에 가로챈 패킷을 그대로 다시 보내는 공격이에요." },
];

export default function Help() {
  return (
    <main className="max-w-[1600px] p-8">
      {/* 제목 줄 */}
      <div className="flex flex-wrap items-center gap-3">
        <h4 className="text-3xl font-bold text-slate-900">도움말</h4>

        <span className="ml-auto flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-600">
          <CircleHelp size={14} />
          PacketLab 사용 안내
        </span>
      </div>

      {/* 메뉴 안내 */}
      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
        <h5 className="text-xl font-bold text-slate-900">메뉴 안내</h5>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {guides.map(({ title, icon: Icon, text }) => (
            <div key={title} className="rounded-xl border border-slate-300 p-5">
              <p className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Icon size={18} className="text-blue-700" />
                {title}
              </p>
              <p className="mt-2 text-sm text-slate-600">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 공격 용어 */}
      <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h5 className="text-xl font-bold text-slate-900">공격 용어</h5>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {terms.map(({ name, icon: Icon, text }) => (
            <div key={name} className="rounded-xl border border-red-200 bg-red-50 p-5">
              <p className="flex items-center gap-2 text-base font-bold text-red-900">
                <Icon size={18} />
                {name}
              </p>
              <p className="mt-2 text-sm text-red-800">{text}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
