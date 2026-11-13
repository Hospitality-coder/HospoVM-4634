import type { ReactNode } from "react";
import { Link } from "wouter";

export const SUPPORT_EMAIL = "Marlo@Orientalteahouse.com.au";
export const UPDATED = "13 November 2026";

/** Public page frame for the privacy policy, support and account-deletion pages (no sign-in). */
export function LegalLayout({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <div className="paper-texture min-h-screen">
      <header className="bg-[var(--side)]">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-5">
          <Link href="/" className="flex items-center gap-3">
            <img src="/images/ot-logo.png" alt="Oriental Teahouse" className="h-8 w-auto" />
          </Link>
          <nav className="flex gap-4 text-[12.5px] text-[#cfc4b4]">
            <Link href="/privacy" className="hover:text-white">Privacy</Link>
            <Link href="/support" className="hover:text-white">Support</Link>
            <Link href="/delete-account" className="hover:text-white">Delete account</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10 sm:py-14">
        <div className="mb-2 flex items-center gap-3">
          <span className="eyebrow">{eyebrow}</span>
          <span className="gold-rule" />
        </div>
        <h1 className="font-display text-[40px] leading-[1.05] font-semibold sm:text-[48px]">{title}</h1>
        <div className="legal mt-8 space-y-6 text-[14.5px] leading-relaxed text-ink/85">{children}</div>
        <footer className="mt-14 border-t border-line pt-6 text-[12.5px] text-mute">
          OT Group is the team app of Oriental Teahouse Group, Melbourne, Australia ·{" "}
          <a className="underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
        </footer>
      </main>
    </div>
  );
}

export function H2({ children }: { children: ReactNode }) {
  return <h2 className="font-display pt-2 text-[26px] font-semibold text-ink">{children}</h2>;
}

export function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5">
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  );
}
