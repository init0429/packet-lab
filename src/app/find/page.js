import { redirect } from "next/navigation";

// 비밀번호는 구글 계정이 관리한다 (https://accounts.google.com 에서 재설정)
export default function Find() {
  redirect("/login");
}
