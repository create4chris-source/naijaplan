import type { Metadata } from "next";
import { Designer } from "@/components/Designer";
import { Header } from "@/components/Shell";

export const metadata: Metadata = { title: "Draw a plan", description: "Enter your plot and the rooms you want, and get floor plans that fit." };
export default function Page() { return <><script dangerouslySetInnerHTML={{ __html: 'if(/plan=|saved=/.test(location.hash))document.documentElement.dataset.view="plan"' }} /><Header /><noscript><p className="p-6">NaijaPlan draws plans in your browser, so it needs JavaScript. Please turn it on and reload.</p></noscript><Designer /></>; }
