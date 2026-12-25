import type { Metadata } from "next";
import { Designer } from "@/components/Designer";
import { Header } from "@/components/Shell";

export const metadata: Metadata = { title: "Draw a plan", description: "Enter your plot and the rooms you want, and get floor plans that fit." };
/**
 * Runs before anything else. The first part hides the form when the address holds a plan. The second keeps a plan link that
 * arrives while the page is starting: Next.js reads the address, starts up, then writes back the one it read, which wiped the
 * link and left the form. So its first write keeps the address as it is by then.
 */
const EARLY = 'if(/plan=|saved=/.test(location.hash))document.documentElement.dataset.view="plan";(function(h,write){h.replaceState=function(state,title){delete h.replaceState;write.call(h,state,title,location.href)}})(history,history.replaceState)';
export default function Page() { return <><script dangerouslySetInnerHTML={{ __html: EARLY }} /><Header /><noscript><p className="p-6">NaijaPlan draws plans in your browser, so it needs JavaScript. Please turn it on and reload.</p></noscript><Designer /></>; }
