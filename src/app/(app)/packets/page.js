"use client";

import { useEffect, useState } from "react";
import { Lock, LockOpen, Radio } from "lucide-react";
import PageHeader, { Chip } from "@/components/PageHeader";
import usePacketLab from "@/hooks/usePacketLab";
import { getHealth, listPackets } from "@/lib/packetlab";
import { LAYERS, fmtTime } from "@/lib/labels";

// 층별 크기를 한 줄 막대와 칩으로 보여 준다
function LayerBar({ layers }) {
  const shown = LAYERS.filter((layer) => layer.key in layers);
  const total = shown.reduce((sum, layer) => sum + layers[layer.key], 0);

  return (
    <>
      <div className="flex h-4 overflow-hidden rounded-full bg-slate-100">
        {shown.map((layer) => (
          <div key={layer.key} className={layer.color} style={{ width: `${(layers[layer.key] / total) * 100}%` }} />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {shown.map((layer) => (
          <span key={layer.key} className={`rounded-lg px-3 py-2 text-sm text-slate-800 ${layer.color}`}>
            {layer.name} {layers[layer.key]}B
          </span>
        ))}
      </div>
    </>
  );
}

export default function Packets() {
  const lab = usePacketLab();
  const [packets, setPackets] = useState(null);
  const [health, setHealth] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const newestId = lab.lastPacket?.id;

  // 새 패킷이 잡힐 때마다 목록을 다시 불러온다
  useEffect(() => {
    listPackets(30).then(setPackets).catch(() => {});
  }, [newestId]);

  useEffect(() => {
    getHealth().then(setHealth).catch(() => {});
  }, []);

  const selected = packets?.find((p) => p.id === selectedId) ?? packets?.[0] ?? null;
  const captureOn = health?.capture === "on";

  return (
    <main className="max-w-[1600px] p-8">
      <PageHeader title="패킷 보기">
        <Chip icon={Radio}>{health ? (captureOn ? "패킷 캡처 켜짐" : "패킷 캡처 꺼짐") : "서버 연결 안 됨"}</Chip>
        <Chip>최근 {packets?.length ?? 0}개</Chip>
      </PageHeader>

      {packets?.length === 0 || !packets ? (
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
          <h5 className="text-xl font-bold text-slate-900">아직 잡힌 패킷이 없어요</h5>
          <p className="mt-2 text-sm text-slate-600">
            {!packets
              ? "서버(8000번)에 연결되지 않았어요. 백엔드를 켠 뒤 새로고침해 주세요."
              : "ESP32가 값을 보내면 이곳에 패킷이 쌓여요. 패킷 캡처는 서버를 관리자 권한으로 실행해야 켜져요."}
          </p>
        </section>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.4fr]">
          {/* 패킷 목록 */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h5 className="text-xl font-bold text-slate-900">패킷 목록</h5>
            <ul className="mt-4 flex max-h-[560px] flex-col gap-2 overflow-y-auto">
              {packets.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm cursor-pointer ${
                      p.id === selected.id
                        ? "border-blue-700 bg-blue-50"
                        : "border-slate-300 bg-white hover:bg-slate-100"
                    }`}
                  >
                    <span className="font-mono font-bold text-slate-900">#{p.id}</span>
                    <span className="text-slate-600">{fmtTime(p.captured_at)}</span>
                    <span className="ml-auto flex items-center gap-1 text-slate-600">
                      {p.encrypted ? <Lock size={14} /> : <LockOpen size={14} />}
                      {p.total_bytes}B
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {/* 선택한 패킷 */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h5 className="text-xl font-bold text-slate-900">패킷 #{selected.id}</h5>
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-600">
                {selected.src_ip} → :{selected.dst_port}
              </span>
              <span className="ml-auto text-sm text-slate-600">{fmtTime(selected.captured_at)}</span>
            </div>

            <div className="mt-4">
              <LayerBar layers={selected.layers} />
            </div>

            <p className="mt-4 text-sm text-slate-600">
              {selected.encrypted ? (
                <>전체 {selected.total_bytes}B, 내용은 <b className="text-slate-900">암호화</b>되어 읽을 수 없어요.</>
              ) : (
                <>전체 {selected.total_bytes}B 중 측정값은 <b className="text-slate-900">{selected.layers.body}B</b>뿐이에요.</>
              )}
            </p>

            <h6 className="mt-5 text-base font-bold text-slate-900">
              {selected.encrypted ? "암호문 미리보기 (16진수)" : "HTTP 내용"}
            </h6>
            <pre className="mt-2 max-h-[280px] overflow-auto whitespace-pre-wrap break-all rounded-xl bg-slate-100 p-4 font-mono text-xs text-slate-800">
              {selected.encrypted ? selected.preview_hex : selected.http_text}
            </pre>
          </section>
        </div>
      )}
    </main>
  );
}
