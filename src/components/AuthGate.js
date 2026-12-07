"use client";

// 실험실 화면 보호: 로그인 기능이 켜져 있으면 학교 계정으로 로그인한 사람만 들어온다.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import useAuth from "@/hooks/useAuth";
import { authEnabled, isSchoolEmail, signOut } from "@/lib/supabase";

export default function AuthGate({ children }) {
  const router = useRouter();
  const { loading, user } = useAuth();
  const allowed = !authEnabled || (user && isSchoolEmail(user.email));

  useEffect(() => {
    if (!authEnabled || loading) return;
    if (!user) router.replace("/login");
    else if (!isSchoolEmail(user.email)) signOut().then(() => router.replace("/login?error=domain"));
  }, [loading, user, router]);

  if (!allowed) {
    return <p className="p-8 text-sm text-slate-500">로그인 확인 중...</p>;
  }
  return children;
}
