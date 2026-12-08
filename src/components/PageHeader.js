// 모든 화면 맨 위의 제목 줄: 왼쪽 제목, 오른쪽 작은 칩들
export function Chip({ icon: Icon, children }) {
  return (
    <span className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-600">
      {Icon && <Icon size={14} />}
      {children}
    </span>
  );
}

export default function PageHeader({ title, children }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <h4 className="text-3xl font-bold text-slate-900">{title}</h4>
      {children && <div className="ml-auto flex flex-wrap justify-end gap-2">{children}</div>}
    </div>
  );
}
