import Link from "next/link";
import { buttonClass } from "@/components/buttons";
import { Header, Main } from "@/components/Shell";

export default function NotFound() { return <><Header /><Main className="py-12"><h1 className="text-4xl">There is no page here</h1><p className="mt-2">The address may be mistyped. Shared plans start with /design/.</p><Link href="/" className={buttonClass("main", "mt-5")}>Go to the start</Link></Main></>; }
