"use client";

// 공격 기록과 통계를 불러오는 훅. 새 공격이 생기면 자동으로 다시 불러온다.
//   const { lab, stats, attacks } = useAttackData(30);

import { useEffect, useState } from "react";
import usePacketLab from "@/hooks/usePacketLab";
import { getStats, listAttacks } from "@/lib/packetlab";

export default function useAttackData(limit = 20) {
  const lab = usePacketLab();
  const [stats, setStats] = useState(null);
  const [attacks, setAttacks] = useState(null);
  const lastId = lab.state?.last_attack?.id;

  useEffect(() => {
    getStats().then(setStats).catch(() => {});
    listAttacks(limit).then(setAttacks).catch(() => {});
  }, [lastId, limit]);

  return { lab, stats, attacks };
}
