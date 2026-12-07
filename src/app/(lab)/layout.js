import Sidebar from "@/components/Sidebar";
import AuthGate from "@/components/AuthGate";

// 홈, 패킷 보기, 공격 콘솔 등 실험실 화면이 함께 쓰는 틀
export default function LabLayout({ children }) {
  return (
    <AuthGate>
      <div className="min-h-dvh bg-slate-50">
        <Sidebar />
        {/* 본문: navbar 너비(w-24)만큼 왼쪽 비움 */}
        <main className="ml-24 max-w-[1600px] p-8">{children}</main>
      </div>
    </AuthGate>
  );
}
