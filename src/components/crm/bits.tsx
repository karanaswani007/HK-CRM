import { Link } from "@tanstack/react-router";
import * as Dialog from "@radix-ui/react-dialog";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={cn("rounded-2xl border border-line bg-card shadow-card", className)}>
      {children}
    </section>
  );
}

export function Button({
  children,
  className,
  variant = "primary",
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "soft" | "danger" }) {
  const styles = {
    primary: "bg-primary text-on-primary hover:opacity-90",
    ghost: "bg-transparent text-ink hover:bg-primary-2",
    soft: "bg-primary-2 text-primary hover:opacity-80",
    danger: "bg-danger-soft text-danger hover:opacity-80",
  }[variant];
  return (
    <button
      type={type}
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold transition disabled:opacity-50",
        styles,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5 text-sm">
      <span className="font-medium text-muted">{label}</span>
      {children}
    </label>
  );
}

export const controlClass =
  "h-11 w-full rounded-xl border border-line bg-card px-3 text-sm text-ink outline-none focus:border-primary";

export function Modal({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-navy/50" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[85vh] w-[min(36rem,calc(100%-1.5rem))] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-2xl border border-line bg-card p-5 shadow-card">
          <div className="mb-4 flex items-start justify-between gap-3">
            <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
            <Dialog.Close className="grid size-9 place-items-center rounded-full hover:bg-primary-2" aria-label="Close">
              <X className="size-4" />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Spark({ data, className }: { data: number[]; className?: string }) {
  if (data.length < 2) return null;
  const max = Math.max(...data, 1);
  const w = 128;
  const h = 36;
  const d = data
    .map((value, i) => {
      const x = (i / (data.length - 1)) * w;
      const y = h - 3 - (value / max) * (h - 8);
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={cn("h-9 w-full", className)} aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const hue = name.split("").reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 360;
  return (
    <span
      className={cn("grid size-9 shrink-0 place-items-center rounded-full text-xs font-bold text-on-primary", className)}
      style={{ background: `hsl(${hue} 55% 42%)` }}
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function BrandMark({ light = false }: { light?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className={cn("grid size-9 place-items-center rounded-xl", light ? "bg-white/10" : "bg-primary")}>
        <svg viewBox="0 0 24 24" className="size-5 text-on-primary" aria-hidden>
          <path fill="currentColor" d="M4 16h3V8H4v8zm6 0h3V4h-3v12zm6 0h3v-6h-3v6z" />
        </svg>
      </span>
      <span>
        <span className={cn("block text-sm font-extrabold tracking-tight", light ? "text-sidebar-fg" : "text-ink")}>
          HK CRM
        </span>
      </span>
    </span>
  );
}

export function SoftTech({ className, light = false }: { className?: string; light?: boolean }) {
  return (
    <p className={cn("text-xs leading-5", light ? "text-sidebar-muted" : "text-muted", className)}>
      Developed by{" "}
      <a href="https://hksofttech.vercel.app" className="font-semibold underline-offset-2 hover:underline" target="_blank" rel="noreferrer">
        HK SoftTech
      </a>
      <span className="mt-0.5 block">https://hksofttech.vercel.app</span>
    </p>
  );
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">{body}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function PageTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function BackHome() {
  return (
    <Link to="/" className="text-sm font-semibold text-primary">
      HK CRM
    </Link>
  );
}
