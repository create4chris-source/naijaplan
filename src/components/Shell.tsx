import Link from "next/link";
import type { ReactNode } from "react";
import { DISCLAIMER } from "@/lib/words";
import { contactUrl } from "@/lib/contact";
import { Connection } from "./Connection";
import { Icon, Mark } from "./icons";

export const REPO = "https://github.com/create4chris-source/naijaplan";

/** Dark on the landing page, light on the tool screens: it takes the colours of the page it sits on. */
export function Header() {
  const link = "flex min-h-12 min-w-12 items-center justify-center px-[min(0.75rem,2.6vw)] font-semibold no-underline underline-offset-8 hover:underline";
  return (
    <>
      <header className="relative z-10 bg-page">
        <div className="mx-auto flex h-13 max-w-6xl items-center justify-between gap-2 px-4">
          <Link href="/" className="-ml-1 flex min-h-12 items-center gap-2.5 px-1 text-lg font-bold tracking-tight no-underline"><Mark size={22} /><span translate="no" className="max-[17rem]:sr-only">NaijaPlan</span></Link>
          <nav aria-label="Main" className="-mr-[min(0.75rem,2.6vw)] flex items-center"><Link href="/saved/" className={link}>Saved</Link><Link href="/rules/" className={link}>Rules</Link></nav>
        </div>
      </header>
      <Connection />
    </>
  );
}

/** The safety notice. Always in full, on every screen that shows a plan. */
export const Safety = ({ className = "" }: { className?: string }) => (
  <p className={`flex gap-2.5 bg-warning-tint text-[0.9rem] font-semibold leading-snug text-warning ${className}`}><Icon name="warn" size={20} /><span>{DISCLAIMER}</span></p>
);

/** How sure we are of a figure: an icon and a word, never colour alone. */
export const Badge = ({ ok, yes, no }: { ok: boolean; yes: string; no: string }) => (
  <p className={`col-start-1 inline-flex w-fit items-center gap-1 rounded-control px-2 py-1 text-[0.875rem] font-bold leading-none md:col-start-auto ${ok ? "bg-pass-tint text-pass" : "bg-warning-tint text-warning"}`}><Icon name={ok ? "tick" : "warn"} size={16} />{ok ? yes : no}</p>
);

/** Opens a WhatsApp chat with us, with the first words typed. Shows nothing until there is a number in `src/lib/contact.ts`. */
export function Contact({ text = "Hello NaijaPlan. ", className = "", children }: { text?: string; className?: string; children: ReactNode }) {
  const href = contactUrl(text);
  return href && <a className={`inline-flex min-h-12 items-center gap-2 underline ${className}`} href={href} target="_blank" rel="noopener noreferrer"><Icon name="chat" size={20} />{children}</a>;
}

export function Footer({ notice = true }: { notice?: boolean }) {
  return (
    <footer className="mt-20">
      <div className="mx-auto grid max-w-6xl gap-5 border-t border-hairline px-4 py-8 text-[0.95rem] text-muted md:grid-cols-[2fr_1fr]">
        {notice && <p className="max-w-prose">{DISCLAIMER}</p>}
        <p className={`flex flex-wrap items-center gap-x-5 ${notice ? "md:justify-end" : ""}`}><Contact>Chat with us on WhatsApp</Contact><Link className="inline-flex min-h-12 items-center underline" href="/prices/">Building prices</Link><a className="inline-flex min-h-12 items-center underline" href={REPO}>Open source on GitHub</a></p>
      </div>
    </footer>
  );
}

export const Main = ({ children, className = "" }: { children: ReactNode; className?: string }) => <main id="main" className={`mx-auto w-full max-w-6xl px-4 ${className}`}>{children}</main>;
