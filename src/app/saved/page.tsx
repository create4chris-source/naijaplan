import type { Metadata } from "next";
import { Footer, Header, Main } from "@/components/Shell";
import { SavedList } from "@/components/SavedList";

export const metadata: Metadata = { title: "Saved plans", description: "Plans saved on this device, and project files you can open again." };
export default function Page() { return <><Header /><Main className="py-6"><h1 className="text-3xl">Saved plans</h1><p className="mt-1 max-w-prose text-soft">These are kept on this device only. Clearing your browser data removes them, so download the project file for anything you want to keep.</p><SavedList /></Main><Footer /></>; }
