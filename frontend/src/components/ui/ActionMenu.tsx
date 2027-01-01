import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

interface ActionMenuProps {
  /** The button's words, or its name for screen readers when `trigger` draws it. */
  label: string;
  children: ReactNode;
  trigger?: ReactNode;
  triggerClassName?: string;
  /** Opens above the button, for one at the bottom of the screen. */
  up?: boolean;
}

/** A button that opens a small menu of secondary actions. */
export function ActionMenu({ label, children, trigger, triggerClassName = "btn btn-secondary px-3.5 py-2 text-sm", up }: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className={triggerClassName}
        aria-label={trigger ? label : undefined}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {trigger ?? <>{label}<ChevronDown size={14} aria-hidden="true" /></>}
      </button>
      {open && (
        <div
          role="menu"
          onClick={() => setOpen(false)}
          className={`absolute left-0 ${up ? "bottom-full mb-1.5 w-full min-w-[13rem]" : "top-full mt-1.5 min-w-[11rem]"} z-30 p-1 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)]`}
          style={{ boxShadow: "var(--shadow-md)" }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

export function ActionMenuItem({ className = "", children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      role="menuitem"
      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-hover)] disabled:opacity-50 ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
