import Link from "next/link";
import { redirect } from "next/navigation";
import Image from "next/image";

const inputClass = `
  w-full rounded-xl border border-sky-200 bg-white px-5 py-4
  text-sky-900 placeholder:text-gray-400
  outline-none transition duration-200
  focus:border-sky-400 focus:ring-4 focus:ring-sky-100
`;

const labelClass = `
  w-full max-w-[470px] self-center flex flex-col gap-3
  text-lg font-semibold text-sky-900
`;

export default function Login() {
  async function handleLogin(formData) {
    "use server";
    // TODO: 로그인 확인 처리
    redirect("/homee"); // 홈 화면으로 이동
  }

  return (
    <div className="flex justify-center items-center min-h-dvh flex-col pt-15 pb-10 px-4 bg-sky-50">
      <div className="w-full max-w-[640px] mb-8">
        <Image src="/logo.png" alt="로고" width={280} height={280} />
      </div>

      <form
        action={handleLogin}
        className="flex flex-col gap-8 w-full max-w-[640px] min-h-[550px] rounded-3xl bg-white p-8 pt-12
        border border-sky-100 shadow-lg shadow-sky-200/60"
      >
        <label className={labelClass}>
          이메일
          <input
            type="email"
            name="email"
            autoComplete="email"
            placeholder="example@email.com"
            required
            className={inputClass}
          />
        </label>

        <label className={labelClass}>
          비번
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            placeholder="비번을 입력하세요"
            required
            className={inputClass}
          />
        </label>

        <p className="w-full max-w-[470px] self-center text-right text-sm text-sky-700 -mt-5">
          비밀번호를 잊으셨나요?{" "}
          <Link href="/find" className="font-semibold text-sky-500 hover:text-sky-600 underline-offset-4 hover:underline">
            비밀번호 찾기
          </Link>
        </p>

        <button
          type="submit"
          className="
            w-full max-w-[470px] self-center mt-6 rounded-xl py-3.5
            bg-linear-to-br from-sky-400 to-cyan-500
            text-white text-lg font-semibold
            shadow-lg shadow-sky-300/60
            transition duration-300 ease-out cursor-pointer
            hover:-translate-y-0.5 hover:shadow-xl hover:shadow-sky-400/60 hover:from-sky-500 hover:to-cyan-600
            active:translate-y-0 active:scale-95
          "
        >
          로그인
        </button>

        <p className="text-center text-sm text-sky-700">
          계정이 없나요?{" "}
          <Link href="/join" className = "font-semibold text-sky-500 hover:text-sky-600 underline-offset-4 hover:underline">
            회원가입
          </Link>
        </p>
      </form>
    </div>
  );
}
