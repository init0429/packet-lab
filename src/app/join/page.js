import { redirect } from "next/navigation";

// 학교 구글 계정으로 처음 로그인하면 자동으로 가입된다
export default function Join() {
  redirect("/login");
}
