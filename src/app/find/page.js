import Link from "next/link";
import { redirect } from "next/navigation";
import Image from "next/image";

const inputClass = `
  w-full rounded-xl border border-sky-200 bg-white px-5 py-4
  text-sky-900 placeholder:text-gray-400
  outline-none transition duration-200
  focus:border-sky-400 focus:ring-4 focus:ring-sky-100
`;

export default function Find() {
  async function handleFind(formData) {
    "use server";
    // TODO: 비밀번호 재설정 메일 보내기 (formData.get("email"))
    redirect("/login");
  }

  return (
    <div className="flex justify-center items-center min-h-dvh flex-col pt-15 pb-10 px-4 bg-sky-50">
      <div className="w-full max-w-[640px] mb-8">
        <Image src="/logo.png" alt="로고" width={280} height={280} />
      </div>

      <form
        action={handleFind}
        className="flex flex-col gap-8 w-full max-w-[640px] rounded-3xl bg-white p-8 pt-12
        border border-sky-100 shadow-lg shadow-sky-200/60"
      >
        <div className="w-full max-w-[470px] self-center">
          <h1 className="text-2xl font-semibold text-sky-900">비밀번호 찾기</h1>
          <p className="mt-2 text-sm text-sky-700">가입한 이메일을 적으면 비밀번호를 다시 정하는 방법을 보내 드려요.</p>
        </div>

        <label className="w-full max-w-[470px] self-center flex flex-col gap-3 text-lg font-semibold text-sky-900">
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

        <button
          type="submit"
          className="
            w-full max-w-[470px] self-center rounded-xl py-3.5
            bg-linear-to-br from-sky-400 to-cyan-500
            text-white text-lg font-semibold
            shadow-lg shadow-sky-300/60
            transition duration-300 ease-out cursor-pointer
            hover:-translate-y-0.5 hover:shadow-xl hover:shadow-sky-400/60 hover:from-sky-500 hover:to-cyan-600
            active:translate-y-0 active:scale-95
          "
        >
          메일 보내기
        </button>

        <p className="text-center text-sm text-sky-700">
          비밀번호가 생각났나요?{" "}
          <Link href="/login" className="font-semibold text-sky-500 hover:text-sky-600 underline-offset-4 hover:underline">
            로그인
          </Link>
        </p>
      </form>
    </div>
  );
}
