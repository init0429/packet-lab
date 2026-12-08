"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Layers, House, Zap, Shield, ChartColumn, Flag, CircleHelp, User } from "lucide-react";

const menus = [
  { name: "홈", href: "/homee", icon: House },
  { name: "패킷 보기", href: "/packets", icon: Layers },
  { name: "공격 콘솔", href: "/attack", icon: Zap },
  { name: "방어 설정", href: "/defense", icon: Shield },
  { name: "공격 기록", href: "/history", icon: ChartColumn },
  { name: "미션", href: "/mission", icon: Flag },
];

const bottomMenus = [
  { name: "도움말", href: "/help", icon: CircleHelp },
  { name: "내 계정", href: "/account", icon: User },
];

const itemClass = "flex flex-col items-center gap-1.5 w-full rounded-xl py-3 text-xs transition";

function MenuItem({ name, href, icon: Icon, active }) {
  return (
    <Link
      href={href}
      className={`${itemClass} ${
        active ? "bg-blue-700 text-white" : "text-slate-300 hover:bg-white/10"
      }`}
    >
      <Icon size={26} />
      {name}
    </Link>
  );
}

// 왼쪽 세로 메뉴: 지금 주소와 같은 메뉴가 파란색으로 표시됨
export default function Sidebar() {
  const pathname = usePathname();

  return (
    <nav className="fixed top-0 left-0 flex flex-col items-center w-24 h-dvh overflow-y-auto bg-[#141a2e] px-2 py-4">
      <Layers size={36} className="shrink-0 text-white mb-6" />

      <div className="flex flex-col gap-2 w-full">
        {menus.map((menu) => (
          <MenuItem key={menu.href} {...menu} active={pathname === menu.href} />
        ))}
      </div>

      {/* 아래 메뉴: mt-auto로 맨 아래에 붙임 */}
      <div className="flex flex-col gap-2 w-full mt-auto pt-4">
        {bottomMenus.map((menu) => (
          <MenuItem key={menu.href} {...menu} active={pathname === menu.href} />
        ))}
      </div>
    </nav>
  );
}
