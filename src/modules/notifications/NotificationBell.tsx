// In-app notification surface — a bell in AppLayout's header. No new
// destination screens: every item routes to an existing route (Roadmap,
// Pulse, Parent Dashboard). Same popover/outside-click pattern as
// AppLayout's own account menu, so it looks native to this header rather
// than bolted on.

import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { useNotifications } from "./useNotifications";

export function NotificationBell() {
  const { items } = useNotifications();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[color:var(--app-line,transparent)] bg-white text-foreground shadow-sm transition-colors hover:bg-[color:var(--app-panel-muted,#f3f7f5)]"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={items.length > 0 ? `Notifications — ${items.length} new` : "Notifications"}
      >
        <Bell className="h-4.5 w-4.5" strokeWidth={2.5} />
        {items.length > 0 && (
          <span
            className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10px] font-bold text-primary-foreground shadow"
            style={{ background: "var(--gradient-button)" }}
            aria-hidden="true"
          >
            {items.length}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="glass floating absolute right-0 top-12 z-50 w-72 rounded-2xl p-2 shadow-xl animate-fade-up sm:w-80"
        >
          {items.length === 0 ? (
            <p className="px-3 py-4 text-center text-sm text-muted-foreground">
              You&rsquo;re all caught up.
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {items.map((item) => (
                <li key={item.id}>
                  <Link
                    to={item.to}
                    onClick={() => setOpen(false)}
                    className="flex flex-col gap-0.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-white/60"
                    role="menuitem"
                  >
                    <span className="text-sm font-bold text-foreground">{item.title}</span>
                    <span className="text-xs leading-relaxed text-muted-foreground">
                      {item.message}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
