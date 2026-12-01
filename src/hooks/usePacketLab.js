"use client";

// 화면에서 바로 쓰는 실시간 상태 훅.
//
//   const lab = usePacketLab();
//   lab.state?.device_reading?.temperature    // 내 센서가 잰 값
//   lab.state?.believed_reading?.temperature  // 서버가 믿는 값
//   lab.compromised                           // 최근 위조·재전송이 성공했으면 true (몇 초 유지)
//   lab.lastAttack, lab.lastPacket, lab.connected
//   lab.refresh()                             // 즉시 다시 불러오기

import { useCallback, useEffect, useState } from "react";
import { getState, subscribe } from "@/lib/packetlab";

export default function usePacketLab() {
  const [state, setState] = useState(null);
  const [lastPacket, setLastPacket] = useState(null);
  const [lastAttack, setLastAttack] = useState(null);
  const [connected, setConnected] = useState(false);
  const [now, setNow] = useState(() => Date.now() / 1000);
  // 라즈베리파이와 이 기기의 시계가 달라도 되도록 서버 시각 기준으로 비교한다
  const [offset, setOffset] = useState(0);

  const applyState = useCallback((s) => {
    setState(s);
    if (s?.server_time) setOffset(s.server_time - Date.now() / 1000);
  }, []);
  const refresh = useCallback(() => getState().then(applyState).catch(() => {}), [applyState]);

  useEffect(() => {
    const off = subscribe((event, data) => {
      if (event === "connection") return setConnected(data.ok);
      if (event === "state") return applyState(data);
      if (event === "packet") setLastPacket(data);
      if (event === "attack") setLastAttack(data);
      // 값·단계·공격이 바뀌면 상태 전체를 다시 받는다 (계산은 서버가 한다)
      if (["reading", "attack", "defense", "reset"].includes(event)) refresh();
    });
    // ESP32 온라인 여부와 위조 표시 시간이 흐르도록 1초마다 시계를 갱신하고 5초마다 상태를 맞춘다
    const tick = setInterval(() => setNow(Date.now() / 1000), 1000);
    const poll = setInterval(refresh, 5000);
    return () => {
      off();
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [refresh, applyState]);

  const compromised = Boolean(state?.incident && state.incident.until > now + offset);

  return { state, lastPacket, lastAttack, connected, compromised, refresh };
}
