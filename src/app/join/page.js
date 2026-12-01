import Link from "next/link";
import { redirect } from "next/navigation";
import Image from "next/image"; 

const inputClass = `
  w-full rounded-xl border border-sky-200 bg-white px-4 py-3
  text-sky-900 placeholder:text-gray-400
  outline-none transition duration-200
  focus:border-sky-400 focus:ring-4 focus:ring-sky-100
`;

export default function Join() {
  // 서버에서 실행되는 함수 (폼 제출 시 호출됨)
  async function handleJoin(formData) {
    "use server";
    // TODO: 회원가입 처리 (formData.get("email") 처럼 값을 꺼냄)
    redirect("/login"); // 로그인 화면으로 이동
  }

  return (
    <div className="flex justify-center items-center min-h-dvh flex-col pt-28 pb-10 px-4 bg-sky-50">
      <div className = "w-full max-w-[640px] mb-8">
        <Image src = "/logo.png" alt="로고" width={280} height={280}/>
      </div> 

      {/* 가입 카드 */}
      <form
        action={handleJoin}
        className="flex flex-col gap-7 w-full max-w-[640px] min-h-[600px] rounded-3xl bg-white p-8
        border border-sky-100 shadow-lg shadow-sky-200/60"
      >
        <label className="flex flex-col gap-2 text-sm font-semibold text-sky-900">
          이름
          <input
            type="text"
            name="name"
            autoComplete="name"
            placeholder="이름을 입력하세요"
            required
            className={inputClass}
          />
        </label>

        <label className="flex flex-col gap-2 text-sm font-semibold text-sky-900">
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

        <label className="flex flex-col gap-2 text-sm font-semibold text-sky-900">
          비밀번호
          <input
            type="password"
            name="password"
            autoComplete="new-password"
            placeholder="비밀번호를 입력하세요"
            required
            className={inputClass}
          />
        </label>

        <label className="flex flex-col gap-2 text-sm font-semibold text-sky-900">
          비밀번호 확인
          <input
            type="password"
            name="passwordConfirm"
            autoComplete="new-password"
            placeholder="비밀번호를 다시 입력하세요"
            required
            className={inputClass}
          />
        </label>

        <button
          type="submit"
          className="
            mt-2 rounded-xl py-3.5
            bg-linear-to-br from-sky-400 to-cyan-500
            text-white text-lg font-semibold
            shadow-lg shadow-sky-300/60
            transition duration-300 ease-out cursor-pointer
            hover:-translate-y-0.5 hover:shadow-xl hover:shadow-sky-400/60 hover:from-sky-500 hover:to-cyan-600
            active:translate-y-0 active:scale-95
          "
        >
          가입하기
        </button>

        <p className="text-center text-sm text-sky-700">
          이미 계정이 있나요?{" "}
          <Link href="/login" className="font-semibold text-sky-500 hover:text-sky-600 underline-offset-4 hover:underline">
            로그인
          </Link>
        </p>
      </form>
    </div>
  );
}
