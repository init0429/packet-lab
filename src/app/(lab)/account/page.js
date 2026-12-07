"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import usePacketLab from "@/hooks/usePacketLab";
import { apiBase, getHealth } from "@/lib/packetlab";
import { timeText } from "@/lib/labText";
import { Badge, PageTitle, Panel } from "@/components/Panel";

function Row({ name, children }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 py-3 first:border-t-0">
      <dt className="w-36 text-sm text-slate-500">{name}</dt>
      <dd className="text-sm text-slate-900">{children}</dd>
    </div>
  );
}

export default function AccountPage() {
  const lab = usePacketLab();
  const [health, setHealth] = useState(null);
  const [api, setApi] = useState("");

  useEffect(() => {
    getHealth()
      .catch(() => ({ ok: false }))
      .then((h) => {
        setApi(apiBase());
        setHealth(h);
      });
  }, []);

  const device = lab.state?.device;

  return (
    <>
      <PageTitle title="내 계정" />

      <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel title="계정">
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            아직 로그인 기능이 서버와 연결되지 않았어요. 지금은 누구나 같은 실험실을 함께 써요.
          </p>
          <div className="mt-4 flex gap-2">
            <Link href="/login" className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100">
              다른 계정으로 로그인
            </Link>
            <Link href="/" className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100">
              로그아웃
            </Link>
          </div>
        </Panel>

        <Panel title="실험실 연결">
          <dl>
            <Row name="백엔드 주소"><code className="font-mono">{api}</code></Row>
            <Row name="서버">
              {health === null ? "확인 중..." : health.ok ? <Badge tone="green">정상</Badge> : <Badge tone="red">연결 안 됨</Badge>}
            </Row>
            <Row name="패킷 캡처">
              {health?.capture === "on" ? <Badge tone="green">켜짐 · {health.capture_iface}</Badge> : <Badge tone="amber">꺼짐</Badge>}
            </Row>
            <Row name="ESP32">
              {device?.online ? <Badge tone="green">연결됨</Badge> : <Badge>끊김</Badge>}
              {device?.ip && <span className="ml-2 font-mono text-slate-500">{device.ip}</span>}
            </Row>
            <Row name="마지막 수신">{timeText(device?.last_seen)}</Row>
            <Row name="방어 단계">{lab.state ? `${lab.state.defense_level}단계` : "--"}</Row>
          </dl>
        </Panel>
      </div>
    </>
  );
}
