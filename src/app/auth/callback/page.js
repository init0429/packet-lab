"use client";

// 구글 로그인 뒤 돌아오는 곳. supabase-js가 주소의 code를 세션으로 바꾼 뒤 학교 계정인지 확인한다.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { isSchoolEmail, signOut, supabase } from "@/lib/supabase";

export default function AuthCallback() {
  const router = useRouter();
  const [message, setMessage] = useState("로그인 중...");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.slice(1));
    const failed = params.get("error_description") || hashParams.get("error_description");
    if (!supabase || failed) {
      router.replace(`/login?error=${encodeURIComponent(failed || "disabled")}`);
      return;
    }
    supabase.auth.getSession().then(async ({ data, error }) => {
      const user = data.session?.user;
      if (error || !user) {
        setMessage("로그인에 실패했어요.");
        router.replace("/login?error=failed");
      } else if (!isSchoolEmail(user.email)) {
        await signOut();
        router.replace("/login?error=domain");
      } else {
        router.replace("/homee");
      }
    });
  }, [router]);

  return <p className="flex min-h-dvh items-center justify-center bg-sky-50 text-sky-900">{message}</p>;
}
