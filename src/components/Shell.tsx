import Link from "next/link";
import type { ReactNode } from "react";
import { DISCLAIMER } from "@/lib/words";
import { Connection } from "./Connection";
import { Mark } from "./icons";

export const REPO = "https://github.com/create4chris-source/naijaplan";

export function Header() {
  return (
    <>
    <header className="border-b-[1.5px] border-ink bg-trace">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4">
        <Link href="/" className="-ml-1 flex min-h-12 items-center gap-2 px-1 font-head text-xl font-semibold no-underline"><Mark size={24} /><span translate="no">NaijaPlan</span></Link>
        <nav aria-label="Main" className="flex items-center">
          <Link href="/saved/" className="flex min-h-12 items-center px-2.5 font-semibold underline-offset-4 hover:underline">Saved</Link>
          <Link href="/rules/" className="flex min-h-12 items-center px-2.5 font-semibold underline-offset-4 hover:underline">Rules</Link>
        </nav>
      </div>
    </header>
    <Connection />
    </>
  );
}

export function Footer() {
  return (
    <footer className="mt-16 border-t-[1.5px] border-ink">
      <div className="mx-auto grid max-w-6xl gap-4 px-4 py-8 text-[0.95rem] text-soft md:grid-cols-[2fr_1fr]">
        <p className="max-w-prose"><strong className="font-semibold text-oxide-deep">{DISCLAIMER}</strong> NaijaPlan helps you have a better first talk with an architect. It does not replace one.</p>
        <p className="md:text-right">Free and open source, MIT licence.<br /><Link className="mr-4 inline-block py-1 underline" href="/prices/">Building prices we use</Link><a className="inline-block py-1 underline" href={REPO}>Code on GitHub</a></p>
      </div>
    </footer>
  );
}

export const Main = ({ children, className = "" }: { children: ReactNode; className?: string }) => <main id="main" className={`mx-auto w-full max-w-6xl px-4 ${className}`}>{children}</main>;
