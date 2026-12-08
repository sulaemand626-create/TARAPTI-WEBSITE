import React from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  subtitle?: string;
  badge?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}

export function PageHeader({
  title,
  description,
  subtitle,
  badge,
  icon,
  actions,
}: PageHeaderProps) {
  const descText = description || subtitle || '';
  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white px-5 py-5 sm:px-6 shadow-xs">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-radial from-[#0F766E]/12 via-[#0F4C81]/5 to-transparent"
      />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5 min-w-0">
          {icon && (
            <div className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#0F4C81]/10 text-[#0F4C81]">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900">
                {title}
              </h1>
              {badge && (
                <span className="rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] font-bold text-[#0F4C81]">
                  {badge}
                </span>
              )}
            </div>
            {descText && (
              <p className="mt-1 text-xs sm:text-sm text-slate-500 leading-relaxed">
                {descText}
              </p>
            )}
          </div>
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
        )}
      </div>
    </div>
  );
}
