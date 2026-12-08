import Sidebar from "@/components/Sidebar";

// 메뉴가 있는 화면들의 공통 틀: 왼쪽 메뉴 + 오른쪽 본문(children)
export default function AppLayout({ children }) {
  return (
    <div className="min-h-dvh bg-slate-50">
      <Sidebar />
      {/* navbar 너비(w-24)만큼 왼쪽 비움 */}
      <div className="ml-24">{children}</div>
    </div>
  );
}
