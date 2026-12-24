import { Work } from "@/components/work/work";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Work",
  description: "Selected design work for Cashu: 3D, film, interface, marks and print.",
};

export default function WorkPage() {
  return (
    <main className="work">
      {/* A phone has no room for it beside the nav, which already says it. */}
      <h1 className="font-pixel text-3xl font-bold tracking-tight max-sm:sr-only">
        Work
      </h1>
      <Work />
    </main>
  );
}
