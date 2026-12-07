// 학교 구글 계정 로그인 (Supabase Auth).
// .env.local 에 NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY 를 넣으면 켜진다.
// 비워 두면 로그인 없이 예전처럼 누구나 쓴다 (개발용).
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const SCHOOL_DOMAIN = "bssm.hs.kr";
export const authEnabled = Boolean(url && key);

export const supabase = authEnabled
  ? createClient(url, key, { auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;

export function isSchoolEmail(email) {
  return typeof email === "string" && email.toLowerCase().endsWith(`@${SCHOOL_DOMAIN}`);
}

export async function signInWithGoogle() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
      // hd: 구글 로그인 창에 학교 계정만 보이게 하는 힌트. 실제 차단은 Supabase 훅과 백엔드가 한다
      queryParams: { hd: SCHOOL_DOMAIN, prompt: "select_account" },
    },
  });
  if (error) throw error;
}

export async function signOut() {
  if (supabase) await supabase.auth.signOut();
}

// 백엔드 호출에 붙일 access token (없으면 null)
export async function getAccessToken() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
