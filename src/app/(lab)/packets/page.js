"use client";

import { useEffect, useState } from "react";
import { Lock, LockOpen } from "lucide-react";
import usePacketLab from "@/hooks/usePacketLab";
import { getHealth, getLatestPacket, listPackets } from "@/lib/packetlab";
import { timeText } from "@/lib/labText";
import { Badge, CodeBlock, Empty, PageTitle, Panel } from "@/components/Panel";

// 계층 이름과 색 (홈 화면 패킷 요약과 같은 색)
const LAYERS = [
  { key: "ethernet", name: "이더넷", color: "bg-slate-200", info: "같은 Wi-Fi 안에서 어느 기기로 갈지 (MAC 주소)" },
  { key: "ip", name: "IP", color: "bg-blue-100", info: "보내는 기기와 받는 기기의 IP 주소" },
  { key: "tcp", name: "TCP", color: "bg-blue-200", info: "포트 번호, 순서 번호: 빠짐없이 순서대로 도착하게" },
  { key: "http_header", name: "HTTP 헤더", color: "bg-blue-300", info: "요청 방법, 경로, 토큰·서명 같은 부가 정보" },
  { key: "body", name: "본문", color: "bg-amber-300", info: "실제 측정값 JSON" },
  { key: "tls", name: "TLS 암호문", color: "bg-violet-300", info: "헤더와 본문이 통째로 암호화된 부분" },
];

function LayerBar({ layers }) {
  const total = Object.values(layers).reduce((a, b) => a + b, 0);
  return (
    <div className="flex h-14 w-full overflow-hidden rounded-xl">
      {LAYERS.filter((l) => l.key in layers).map((l) => (
        <div
          key={l.key}
          style={{ flexGrow: layers[l.key], minWidth: "3.5rem" }}
          className={`flex items-center justify-center px-1 text-xs text-slate-800 ${l.color}`}
          title={`${l.name} ${layers[l.key]}B`}
        >
          <span className="truncate">{l.name} {layers[l.key]}B</span>
        </div>
      ))}
      {total === 0 && <div className="flex-1 bg-slate-100" />}
    </div>
  );
}

function Timeline({ packet }) {
  const t = packet?.timeline;
  if (!t) {
    return (
      <p className="text-sm text-slate-400">
        {packet?.reading_id
          ? "타임라인은 가장 최근 패킷에서만 보여 줘요."
          : "이 패킷과 짝이 맞는 서버 저장 기록이 아직 없어요."}
      </p>
    );
  }
  const steps = [
    { name: "공중에서 잡힘", at: t.captured_at },
    { name: "서버가 받음", at: t.received_at, gap: t.capture_to_receive_ms },
    { name: "DB에 저장", at: t.stored_at, gap: t.receive_to_store_ms },
  ];
  return (
    <ol className="flex flex-wrap items-center gap-2 text-sm">
      {steps.map((s, i) => (
        <li key={s.name} className="flex items-center gap-2">
          {i > 0 && <span className="text-xs text-slate-400">→ {s.gap}ms →</span>}
          <span className="rounded-lg bg-slate-100 px-3 py-2">
            <b className="text-slate-900">{s.name}</b>
            <span className="ml-2 text-slate-500">{timeText(s.at)}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export default function PacketsPage() {
  const lab = usePacketLab();
  const [packets, setPackets] = useState([]);
  const [selected, setSelected] = useState(null);
  const [health, setHealth] = useState(null);

  // 처음에 마지막 패킷과 캡처 상태를 불러온다
  useEffect(() => {
    getLatestPacket().then((p) => p && setSelected(p)).catch(() => {});
    getHealth().then(setHealth).catch(() => {});
  }, []);

  // 실시간 패킷이 올 때마다 목록을 다시 불러온다
  const live = lab.lastPacket;
  const liveId = live?.id;
  useEffect(() => {
    listPackets(30).then(setPackets).catch(() => {});
  }, [liveId]);

  const packet = selected ?? live ?? packets[0];
  const total = packet ? Object.values(packet.layers).reduce((a, b) => a + b, 0) : 0;

  return (
    <>
      <PageTitle title="패킷 보기" description="ESP32가 보낸 전송 하나가 어떤 층으로 감싸여 날아가는지 봐요.">
        <Badge tone={health?.capture === "on" ? "green" : "amber"}>
          패킷 캡처 {health?.capture === "on" ? `켜짐 (${health.capture_iface})` : "꺼짐"}
        </Badge>
      </PageTitle>

      {health && health.capture !== "on" && (
        <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          캡처가 꺼져 있어 새 패킷이 쌓이지 않아요. 라즈베리파이에서 <code className="font-mono">.env</code>의
          CAPTURE_IFACE를 정하고 <code className="font-mono">sudo ./run.sh</code>로 서버를 켜세요.
          {health.capture_error && <> (오류: {health.capture_error})</>}
        </p>
      )}

      <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="flex flex-col gap-4">
          <Panel
            title="계층 분해"
            code="F02"
            aside={packet && <>#{packet.id} · {timeText(packet.captured_at)} · 전체 {total}B</>}
          >
            {packet ? (
              <>
                <LayerBar layers={packet.layers} />
                <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {LAYERS.filter((l) => l.key in packet.layers).map((l) => (
                    <li key={l.key} className="flex gap-3 text-sm">
                      <span className={`mt-1 h-3 w-3 shrink-0 rounded ${l.color}`} />
                      <span>
                        <b className="text-slate-900">{l.name} {packet.layers[l.key]}B</b>
                        <span className="block text-slate-500">{l.info}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                {!packet.encrypted && packet.layers.body && (
                  <p className="mt-4 text-sm text-slate-600">
                    측정값은 전체의 <b className="text-slate-900">{Math.round((packet.layers.body / total) * 100)}%</b>뿐이고,
                    나머지는 배달을 위한 포장이에요.
                  </p>
                )}
              </>
            ) : (
              <Empty>아직 잡힌 패킷이 없어요.</Empty>
            )}
          </Panel>

          <Panel
            title={packet?.encrypted ? "잡힌 내용 (암호문)" : "잡힌 내용 (평문)"}
            aside={packet && (packet.encrypted ? <Lock size={16} /> : <LockOpen size={16} />)}
          >
            {!packet ? (
              <Empty>패킷을 고르면 도청자가 보는 내용이 나와요.</Empty>
            ) : packet.encrypted ? (
              <>
                <CodeBlock>{(packet.preview_hex ?? "").match(/.{1,2}/g)?.join(" ")} …</CodeBlock>
                <p className="mt-3 text-sm text-slate-600">TLS로 암호화되어 토큰도, 온도도 읽을 수 없어요.</p>
              </>
            ) : (
              <CodeBlock>{packet.http_text}</CodeBlock>
            )}
          </Panel>

          <Panel title="여행 타임라인">
            <Timeline packet={packet} />
          </Panel>
        </div>

        <Panel title="잡힌 패킷" aside={`최근 ${packets.length}개`}>
          {packets.length === 0 ? (
            <Empty>아직 잡힌 패킷이 없어요.</Empty>
          ) : (
            <ul className="flex flex-col divide-y divide-slate-100">
              {packets.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(p)}
                    className={`flex w-full items-center gap-3 px-2 py-2.5 text-left text-sm cursor-pointer hover:bg-slate-50 ${
                      packet?.id === p.id ? "bg-blue-50" : ""
                    }`}
                  >
                    <span className="w-12 font-mono text-slate-400">#{p.id}</span>
                    <span className="w-24 whitespace-nowrap text-slate-500">{timeText(p.captured_at)}</span>
                    <span className="flex-1 truncate text-slate-700">{p.src_ip} → :{p.dst_port}</span>
                    <span className="text-slate-500">{p.total_bytes}B</span>
                    {p.encrypted ? <Lock size={14} className="text-violet-600" /> : <LockOpen size={14} className="text-slate-400" />}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
