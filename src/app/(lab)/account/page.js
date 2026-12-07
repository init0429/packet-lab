"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import usePacketLab from "@/hooks/usePacketLab";
import useAuth from "@/hooks/useAuth";
import { apiBase, getHealth, getMe, listMyAttacks } from "@/lib/packetlab";
import { authEnabled, signOut, supabase } from "@/lib/supabase";
import { ATTACK_NAMES, ATTACK_TYPES, timeText } from "@/lib/labText";
import { Badge, CodeBlock, Empty, PageTitle, Panel, ResultBadge } from "@/components/Panel";

function Row({ name, children }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 py-3 first:border-t-0">
      <dt className="w-36 text-sm text-slate-500">{name}</dt>
      <dd className="text-sm text-slate-900">{children}</dd>
    </div>
  );
}

function ProfilePanel({ user, profile, onSignOut }) {
  const meta = user?.user_metadata ?? {};
  const name = profile?.full_name ?? meta.full_name ?? meta.name;
  const avatar = profile?.avatar_url ?? meta.avatar_url;
  const joined = profile?.created_at ?? user?.created_at;

  return (
    <Panel title="계정">
      <div className="flex items-center gap-4">
        {avatar ? (
          // 구글 프로필 사진 (외부 주소라 next/image 대신 img)
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatar} alt="" referrerPolicy="no-referrer" className="h-16 w-16 rounded-full border border-slate-200" />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-200 text-2xl font-bold text-slate-600">
            {(name ?? "?").slice(0, 1)}
          </div>
        )}
        <div>
          <p className="text-xl font-bold text-slate-900">{name ?? "이름 없음"}</p>
          <p className="text-sm text-slate-500">{user?.email}</p>
          {joined && <p className="mt-1 text-xs text-slate-400">가입 {new Date(joined).toLocaleDateString("ko-KR")}</p>}
        </div>
      </div>
      <button
        type="button"
        onClick={onSignOut}
        className="mt-5 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 cursor-pointer hover:bg-slate-100"
      >
        로그아웃
      </button>
    </Panel>
  );
}

function MyAttacks({ me, records, error }) {
  const [open, setOpen] = useState(null);
  if (error) return <Panel title="내 공격 기록"><p className="text-sm text-red-800">{error}</p></Panel>;

  return (
    <Panel
      title="내 공격 기록"
      aside={me && <span className="text-sm text-slate-500">시도 {me.attempts}번 · 성공 {me.successes}번</span>}
    >
      {me && (
        <table className="mb-4 w-full text-center text-sm">
          <thead>
            <tr className="text-slate-500">
              <th className="py-2 text-left font-semibold">방어 단계</th>
              {ATTACK_TYPES.map((t) => <th key={t} className="py-2 font-semibold">{ATTACK_NAMES[t]}</th>)}
            </tr>
          </thead>
          <tbody>
            {[0, 1, 2, 3, 4].map((lvl) => (
              <tr key={lvl} className="border-t border-slate-100">
                <td className="py-2 text-left">{lvl}단계</td>
                {ATTACK_TYPES.map((t) => {
                  const c = me.by_level[lvl][t];
                  return (
                    <td key={t} className="py-2 text-slate-700">
                      {c.attempts ? `${c.successes}/${c.attempts}` : <span className="text-slate-300">-</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {records.length === 0 ? (
        <Empty>아직 내가 실행한 공격이 없어요. 공격 콘솔에서 시작해 보세요.</Empty>
      ) : (
        <ul className="flex flex-col divide-y divide-slate-100">
          {records.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => setOpen(open === r.id ? null : r.id)}
                className="flex w-full flex-wrap items-center gap-3 py-3 text-left text-sm cursor-pointer hover:bg-slate-50"
              >
                <span className="w-24 whitespace-nowrap text-slate-500">{timeText(r.created_at)}</span>
                <span className="w-16 font-semibold text-slate-900">{ATTACK_NAMES[r.type]}</span>
                <Badge>{r.defense_level}단계</Badge>
                <ResultBadge success={r.success} />
                <span className="min-w-0 flex-1 truncate text-slate-600">{r.reason}</span>
              </button>
              {open === r.id && r.detail && (
                <div className="pb-4">
                  <CodeBlock>{JSON.stringify(r.detail, null, 2)}</CodeBlock>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export default function AccountPage() {
  const router = useRouter();
  const lab = usePacketLab();
  const { user } = useAuth();
  const [health, setHealth] = useState(null);
  const [api, setApi] = useState("");
  const [profile, setProfile] = useState(null);
  const [me, setMe] = useState(null);
  const [records, setRecords] = useState([]);
  const [meError, setMeError] = useState("");

  useEffect(() => {
    getHealth()
      .catch(() => ({ ok: false }))
      .then((h) => {
        setApi(apiBase());
        setHealth(h);
      });
  }, []);

  const userId = user?.id;
  const attackCount = lab.state?.last_attack?.id;
  useEffect(() => {
    if (!userId) return;
    // 학생 정보는 Supabase profiles 테이블 (자기 행만 읽을 수 있음)
    supabase.from("profiles").select("full_name, avatar_url, created_at").eq("id", userId).maybeSingle()
      .then(({ data }) => setProfile(data));
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    // 공격 기록은 라즈베리파이 서버에 있다. 새 공격이 생기면 다시 받는다
    Promise.all([getMe(), listMyAttacks(50)])
      .then(([m, list]) => {
        setMe(m);
        setRecords(list);
        setMeError("");
      })
      .catch((e) => setMeError(e.message));
  }, [userId, attackCount]);

  async function handleSignOut() {
    await signOut();
    router.replace("/login");
  }

  const device = lab.state?.device;

  return (
    <>
      <PageTitle title="내 계정" />

      <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-2">
        {authEnabled ? (
          <ProfilePanel user={user} profile={profile} onSignOut={handleSignOut} />
        ) : (
          <Panel title="계정">
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              로그인 기능이 설정되지 않았어요(.env.local의 Supabase 값). 지금은 누구나 같은 실험실을 함께 써요.
            </p>
            <Link href="/login" className="mt-4 inline-block rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100">
              로그인 화면
            </Link>
          </Panel>
        )}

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

        {authEnabled && (
          <div className="xl:col-span-2">
            <MyAttacks me={me} records={records} error={meError} />
          </div>
        )}
      </div>
    </>
  );
}
