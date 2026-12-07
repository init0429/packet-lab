"use client";

// 로그인 상태 훅. authEnabled가 false면 항상 { loading: false, user: null }.
import { useEffect, useState } from "react";
import { authEnabled, supabase } from "@/lib/supabase";

export default function useAuth() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(authEnabled);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return { loading, session, user: session?.user ?? null };
}
