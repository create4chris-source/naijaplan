import type { Metadata } from "next";
import { Footer, Header, Main } from "@/components/Shell";
import { OfflineCard } from "@/components/OfflineCard";
import { SavedList } from "@/components/SavedList";

export const metadata: Metadata = { title: "Saved plans", description: "Plans saved on this device, and project files you can open again." };
export default function Page() {
  return (
    <>
      <Header />
      <Main className="py-5 lg:py-10">
        <div className="max-w-3xl">
          <h1 className="text-[1.75rem] md:text-4xl">Saved plans</h1>
          <p className="mt-2 text-muted">Kept on this device only. Clearing your browser data removes them, so download the project file for any you want to keep.</p>
          <SavedList />
          <section aria-labelledby="offline" className="mt-12"><h2 id="offline" className="mb-3 text-2xl">Use it with no network</h2><OfflineCard /></section>
        </div>
      </Main>
      <Footer />
    </>
  );
}
