import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

// A dashboard page's title. On large screens it is shown inside the dashboard header (one header,
// no separate title row); on phones and tablets the header is too narrow, so it stays in the page.
//   badge  small pill(s) next to the title (e.g. "3 free today" on HR Contacts)
//   tip    an extra line, shown in the page on small screens only (the header keeps to two lines)
// The layout hands over the header spot through PageTitleSlotContext (a state ref, so it is always the
// element on screen, also after a hot reload).

export const PageTitleSlotContext = createContext<HTMLElement | null>(null);

export function PageTitle({
  title,
  subtitle,
  icon,
  badge,
  tip,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: ReactNode;
  badge?: ReactNode;
  tip?: ReactNode;
}) {
  const slot = useContext(PageTitleSlotContext);

  return (
    <>
      <div className={slot ? "lg:hidden" : ""}>
        <h1 className="flex flex-wrap items-center gap-2 text-lg font-bold leading-tight text-gray-900">
          {icon}
          {title}
          {badge}
        </h1>
        {subtitle ? <p className="mt-0.5 text-xs text-gray-500">{subtitle}</p> : null}
        {tip ? <p className="mt-1.5 text-[11px] leading-relaxed text-emerald-800">{tip}</p> : null}
      </div>
      {slot &&
        createPortal(
          <div className="min-w-0">
            <div className="flex min-w-0 items-center gap-2">
              {icon}
              <span className="truncate text-[15px] font-bold leading-tight text-gray-900">{title}</span>
              {badge}
            </div>
            {subtitle ? (
              <p className="mt-0.5 truncate text-xs text-gray-500" title={typeof subtitle === "string" ? subtitle : undefined}>
                {subtitle}
              </p>
            ) : null}
          </div>,
          slot
        )}
    </>
  );
}
