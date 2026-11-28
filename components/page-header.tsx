// Feature: page header with breadcrumbs, an optional badge and actions on the right.
import type { ReactNode } from "react";

export function PageHeader({
  crumbs,
  badge,
  actions,
}: {
  crumbs: string[];
  badge?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex min-h-[60px] flex-wrap items-center gap-2.5 border-b border-line px-4 py-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[13px] text-mute">
        {crumbs.map((c, i) => (
          <span key={i} className="flex items-center gap-1.5">
            {i > 0 && <span>/</span>}
            <span className={i === crumbs.length - 1 ? "font-medium text-ink" : ""}>{c}</span>
          </span>
        ))}
      </div>
      {badge}
      <span className="flex-1" />
      {actions && <div className="flex shrink-0 gap-2 whitespace-nowrap">{actions}</div>}
    </header>
  );
}

export function EmptyState({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="grid flex-1 place-items-center p-10 text-center">
      <div className="max-w-sm">
        <h2 className="text-lg font-medium tracking-tight">{title}</h2>
        <p className="mt-1 text-mute">{text}</p>
        {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  );
}
