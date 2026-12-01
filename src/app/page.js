import Link from "next/link";
import Image from "next/image";

export default function Home() {
  return (
    <div className="flex justify-center items-center min-h-dvh flex-col pt-8 pb-24 bg-sky-50">

      {/* 로고 */}
      <Image
        src="/logo.png"
        alt="로고"
        width={3396}
        height={1000}
        className="w-[70vw] max-w-100 h-auto mb-12"
      />

      {/* 버튼 묶음 */}
      <div className="flex flex-col min-[601px]:flex-row gap-[5vw] min-[601px]:gap-[9vw]">
        <Link
          href="/join"
          className="
            flex items-center justify-center
            w-[60vw] h-[60vw]
            min-w-35 min-h-35
            max-w-85 max-h-85
            rounded-full
            bg-linear-to-br from-sky-400 to-cyan-500
            text-white font-semibold
            shadow-lg shadow-sky-300/60
            transition duration-300 ease-out
            hover:-translate-y-1 hover:shadow-xl hover:shadow-sky-400/60 hover:from-sky-500 hover:to-cyan-600
            active:translate-y-0 active:scale-95
            text-[35px]
            min-[601px]:w-[25vw]
            min-[601px]:h-[25vw]
            min-[601px]:text-[clamp(20px,4vw,57px)]
          "
        >
          회원가입
        </Link>

        <Link
          href="/login"
          className="
            flex items-center justify-center
            w-[60vw] h-[60vw]
            min-w-35 min-h-35
            max-w-85 max-h-85
            rounded-full
            bg-white text-sky-600 font-semibold
            border-4 border-sky-400
            shadow-lg shadow-sky-200/70
            transition duration-300 ease-out
            hover:-translate-y-1 hover:bg-sky-50 hover:shadow-xl
            active:translate-y-0 active:scale-95
            text-[35px]
            min-[601px]:w-[25vw]
            min-[601px]:h-[25vw]
            min-[601px]:text-[clamp(20px,4vw,57px)]
          "
        >
          로그인
        </Link>
      </div>
    </div>
  );
}
