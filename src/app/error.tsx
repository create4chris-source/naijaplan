"use client";
import Link from "next/link";
import { buttonClass } from "@/components/buttons";
import { Main } from "@/components/Shell";
import { Button } from "@/components/ui";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <Main className="py-16"><h1 className="text-4xl">Something broke on this page</h1><p className="mt-3 max-w-prose text-lg text-muted">Your saved plans are not affected. Try again, and if it happens twice, go back to the start.</p><div className="mt-6 flex flex-wrap gap-2"><Button look="main" onClick={reset}>Try again</Button><Link href="/" className={buttonClass()}>Go to the start</Link></div></Main>;
}
