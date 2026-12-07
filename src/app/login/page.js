"use client";

import Link from "next/link";
import Image from "next/image";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import useAuth from "@/hooks/useAuth";
import { SCHOOL_DOMAIN, authEnabled, isSchoolEmail, signInWithGoogle } from "@/lib/supabase";

const ERRORS = {
  domain: `@${SCHOOL_DOMAIN} 학교 계정으로만 로그인할 수 있어요. 구글 계정 선택 창에서 학교 계정을 골라 주세요.`,
  failed: "로그인에 실패했어요. 다시 시도해 주세요.",
  disabled: "로그인 기능이 설정되지 않았어요.",
};

function GoogleMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

// 주소의 ?error= 는 알려진 코드만 그대로 보여 주고, 나머지(Supabase가 준 설명)는 앞에 안내를 붙여 짧게 보여 준다
function errorText(code) {
  if (!code) return "";
  return ERRORS[code] ?? `로그인에 실패했어요: ${code.slice(0, 120)}`;
}

export default function Login() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const urlError = errorText(useSearchParams().get("error"));
  const { loading, user } = useAuth();
  const [clickError, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const error = clickError || urlError;

  // 이미 로그인돼 있으면 바로 실험실로
  useEffect(() => {
    if (!loading && user && isSchoolEmail(user.email)) router.replace("/homee");
  }, [loading, user, router]);

  async function handleLogin() {
    setBusy(true);
    setError("");
    try {
      await signInWithGoogle();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <div className="flex justify-center items-center min-h-dvh flex-col pt-15 pb-10 px-4 bg-sky-50">
      <div className="w-full max-w-[640px] mb-8">
        <Image src="/logo.png" alt="로고" width={280} height={280} />
      </div>

      <div
        className="flex flex-col items-center gap-8 w-full max-w-[640px] rounded-3xl bg-white p-8 py-14
        border border-sky-100 shadow-lg shadow-sky-200/60"
      >
        <div className="text-center">
          <h1 className="text-2xl font-bold text-sky-900">로그인</h1>
          <p className="mt-2 text-sky-700">
            학교 구글 계정(<b>@{SCHOOL_DOMAIN}</b>)으로 로그인해요. 처음이면 자동으로 가입돼요.
          </p>
        </div>

        {error && <p className="w-full max-w-[470px] rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900">{error}</p>}

        {authEnabled ? (
          <button
            type="button"
            onClick={handleLogin}
            disabled={busy}
            className="
              flex w-full max-w-[470px] items-center justify-center gap-3 rounded-xl py-3.5
              border border-slate-300 bg-white text-lg font-semibold text-slate-800
              shadow-sm transition duration-200 cursor-pointer
              hover:-translate-y-0.5 hover:shadow-md hover:bg-slate-50
              active:translate-y-0 active:scale-95 disabled:opacity-60
            "
          >
            <GoogleMark />
            {busy ? "구글로 이동 중..." : "Google 계정으로 로그인"}
          </button>
        ) : (
          <div className="w-full max-w-[470px] text-center">
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              로그인 기능이 아직 설정되지 않았어요(.env.local의 Supabase 값). 지금은 로그인 없이 쓸 수 있어요.
            </p>
            <Link href="/homee" className="mt-4 inline-block font-semibold text-sky-500 hover:text-sky-600 hover:underline">
              실험실로 들어가기
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
