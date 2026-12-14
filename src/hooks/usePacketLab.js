"use client";

// 화면에서 바로 쓰는 실시간 상태 훅.
//
//   const lab = usePacketLab();
//   lab.state?.device_reading?.temperature    // 내 센서가 잰 값
//   lab.state?.believed_reading?.temperature  // 서버가 믿는 값 (내 공격으로 들어간 값 포함)
//   lab.state?.defense_level / device_level   // 내 실습 단계 / 실제 ESP32 전송 단계
//   lab.compromised                           // 최근 위조·재전송이 성공했으면 true (몇 초 유지)
//   lab.lastAttack, lab.lastPacket, lab.connected
//   lab.refresh()                             // 즉시 다시 불러오기

import { useCallback, useEffect, useState } from "react";
import { getState, subscribe } from "@/lib/packetlab";

export default function usePacketLab() {
  const [state, setState] = useState(null);
  const [lastPacket, setLastPacket] = useState(null);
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
      // 실시간 연결은 로그인 토큰을 못 보내 공용 상태만 오므로, 처음 상태는 토큰을 붙여 다시 불러온다
      if (event === "state") return refresh();
      if (event === "packet") setLastPacket(data);
      // 값·단계·공격이 바뀌면 상태 전체를 다시 받는다 (계산은 서버가 한다)
      if (["reading", "attack", "defense", "reset"].includes(event)) refresh();
    });
    // ESP32 온라인 여부와 위조 표시 시간이 흐르도록 1초마다 시계를 갱신하고 5초마다 상태를 맞춘다
    const tick = setInterval(() => setNow(Date.now() / 1000), 1000);
    const poll = setInterval(refresh, 5000);
    refresh();
    return () => {
      off();
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [refresh, applyState]);

  const compromised = Boolean(state?.incident && state.incident.until > now + offset);

  // 다른 학생의 공격은 이벤트로 오지 않게 했으므로, 마지막 공격은 내 상태에서 꺼낸다
  const lastAttack = state?.last_attack ?? null;

  return { state, lastPacket, lastAttack, connected, compromised, refresh };
}
