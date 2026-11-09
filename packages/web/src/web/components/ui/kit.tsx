import { forwardRef, useEffect, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import { Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";

/* ───────── Button ───────── */
type BtnVariant = "primary" | "secondary" | "ghost" | "ink" | "danger" | "jade";
const btnStyles: Record<BtnVariant, string> = {
  primary: "bg-cinnabar text-white hover:bg-[#bf1f18] shadow-[0_1px_0_rgba(0,0,0,.08)]",
  secondary: "bg-card text-ink border border-line hover:border-ink/40",
  ghost: "text-ink/80 hover:bg-paper-2",
  ink: "bg-ink text-[#f3ebdf] hover:bg-ink-2",
  danger: "bg-card text-cinnabar border border-cinnabar/30 hover:bg-cinnabar-soft",
  jade: "bg-jade text-white hover:bg-[#275a49]",
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "md" | "lg"; loading?: boolean; icon?: ReactNode }>(
  ({ variant = "primary", size = "md", loading, icon, className, children, disabled, ...rest }, ref) => (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-[10px] font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap",
        size === "sm" ? "h-8 px-3 text-[12.5px]" : size === "lg" ? "h-11 px-5 text-[14.5px]" : "h-9 px-4 text-[13px]",
        btnStyles[variant],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  ),
);
Button.displayName = "Button";

/* ───────── Card ───────── */
export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-[14px] border border-line bg-card", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({ eyebrow, title, action, className }: { eyebrow?: string; title: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-3 px-5 pt-5 pb-3", className)}>
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
        <h3 className="font-display text-[22px] font-semibold leading-tight text-ink">{title}</h3>
      </div>
      {action}
    </div>
  );
}

/* ───────── Pill ───────── */
type Tone = "jade" | "amber" | "red" | "gold" | "navy" | "mute" | "ink";
const toneStyles: Record<Tone, string> = {
  jade: "bg-jade-soft text-jade",
  amber: "bg-amber-soft text-[#8f5f0c]",
  red: "bg-cinnabar-soft text-cinnabar",
  gold: "bg-gold-soft text-[#7d5f26]",
  navy: "bg-navy-soft text-navy",
  mute: "bg-paper-2 text-mute",
  ink: "bg-ink text-[#f3ebdf]",
};
export function Pill({ tone = "mute", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11.5px] font-medium whitespace-nowrap", toneStyles[tone], className)}>{children}</span>;
}

/* ───────── Form controls ───────── */
const field = "w-full rounded-[10px] border border-line bg-white/70 px-3 text-[13.5px] text-ink placeholder:text-mute/70 focus:border-gold focus:outline-none focus:ring-2 focus:ring-gold/20 transition";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...rest }, ref) => (
  <input ref={ref} className={cn(field, "h-9", className)} {...rest} />
));
Input.displayName = "Input";

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...rest }, ref) => (
  <textarea ref={ref} className={cn(field, "py-2 min-h-[90px]", className)} {...rest} />
));
Textarea.displayName = "Textarea";

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(({ className, children, ...rest }, ref) => (
  <select ref={ref} className={cn(field, "h-9 pr-8 appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%237A6E62%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:12px] bg-[right_10px_center] bg-no-repeat", className)} {...rest}>
    {children}
  </select>
));
Select.displayName = "Select";

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-[12px] font-medium text-ink/80">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11.5px] text-mute">{hint}</span>}
    </label>
  );
}

export function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={checked ? "On" : "Off"}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:opacity-50", checked ? "bg-jade" : "bg-[#d6cbb8]")}
    >
      <span className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow transition-all", checked ? "left-[18px]" : "left-0.5")} />
    </button>
  );
}

/* ───────── Modal ───────── */
export function Modal({ open, onClose, title, eyebrow, children, footer, wide }: { open: boolean; onClose: () => void; title: string; eyebrow?: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <button type="button" aria-label="Close" className="absolute inset-0 cursor-default bg-ink/50 backdrop-blur-[2px]" onClick={onClose} />
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ type: "spring", damping: 26, stiffness: 320 }}
            className={cn("relative flex max-h-[92vh] w-full flex-col rounded-t-[18px] border border-line bg-card shadow-2xl sm:rounded-[18px]", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}
          >
            <div className="flex items-start justify-between gap-4 border-b border-line px-6 pt-5 pb-4">
              <div>
                {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
                <h2 className="font-display text-[24px] font-semibold leading-tight">{title}</h2>
              </div>
              <button onClick={onClose} className="rounded-full p-1.5 text-mute hover:bg-paper-2 hover:text-ink">
                <X className="size-4" />
              </button>
            </div>
            <div className="scroll-thin overflow-y-auto px-6 py-5">{children}</div>
            {footer && <div className="flex justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/* ───────── Misc ───────── */
export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-5 animate-spin text-gold", className)} />;
}

export function Loading({ label = "Loading…", className }: { label?: string; className?: string }) {
  return (
    <div className={cn("flex items-center justify-center gap-3 py-16 text-mute", className)}>
      <Spinner />
      <span className="text-[13px]">{label}</span>
    </div>
  );
}

export function Empty({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon && <div className="mb-3 grid size-12 place-items-center rounded-full bg-paper-2 text-mute">{icon}</div>}
      <div className="font-display text-[20px] font-semibold">{title}</div>
      {body && <p className="mt-1 max-w-sm text-[13px] text-mute">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  const msg = error && typeof error === "object" && "message" in error ? String((error as { message: string }).message) : "Something went wrong";
  return <div className="rounded-[10px] border border-cinnabar/25 bg-cinnabar-soft/60 px-3 py-2 text-[12.5px] text-cinnabar">{msg}</div>;
}

export function Avatar({ name, color, size = 32, className }: { name: string; color?: string; size?: number; className?: string }) {
  return (
    <span
      className={cn("inline-grid shrink-0 place-items-center rounded-full font-semibold text-white", className)}
      style={{ width: size, height: size, background: color ?? "#B8924A", fontSize: size * 0.36 }}
    >
      {initials(name)}
    </span>
  );
}

export function PageHeader({ eyebrow, title, subtitle, actions }: { eyebrow?: string; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow && (
          <div className="mb-2 flex items-center gap-3">
            <span className="eyebrow">{eyebrow}</span>
            <span className="gold-rule" />
          </div>
        )}
        <h1 className="font-display text-[34px] font-semibold leading-[1.05] text-ink md:text-[40px]">{title}</h1>
        {subtitle && <p className="mt-1.5 text-[13.5px] text-mute">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div className={cn("inline-flex rounded-[11px] border border-line bg-paper-2/70 p-1", className)}>
      {items.map((i) => (
        <button
          key={i.value}
          onClick={() => onChange(i.value)}
          className={cn("rounded-[8px] px-3 py-1.5 text-[12.5px] font-medium transition", value === i.value ? "bg-card text-ink shadow-sm" : "text-mute hover:text-ink")}
        >
          {i.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, sub, tone, icon }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "up" | "down" | "flat"; icon?: ReactNode }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <span className="eyebrow">{label}</span>
        {icon && <span className="text-gold">{icon}</span>}
      </div>
      <div className="font-display tnum mt-2 text-[34px] font-semibold leading-none">{value}</div>
      {sub && <div className={cn("mt-2 text-[12px]", tone === "up" ? "text-jade" : tone === "down" ? "text-cinnabar" : "text-mute")}>{sub}</div>}
    </Card>
  );
}

export function Progress({ value, className, color }: { value: number; className?: string; color?: string }) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-paper-2", className)}>
      <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color ?? "var(--jade)" }} />
    </div>
  );
}

/** Staggered fade-up wrapper for page sections. */
export function Reveal({ children, i = 0, className }: { children: ReactNode; i?: number; className?: string }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, duration: 0.35, ease: "easeOut" }}>
      {children}
    </motion.div>
  );
}
