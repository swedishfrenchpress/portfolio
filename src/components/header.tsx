"use client";

import { ModeToggle } from "@/components/mode-toggle";
import { useMondo } from "@/components/mondo/mondo-provider";
import { PlanetToggle } from "@/components/mondo/planet-toggle";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { label: "index", href: "/" },
  { label: "projects", href: "/projects" },
  { label: "work", href: "/work" },
  { label: "talks", href: "/talks" },
];

export function Header() {
  const pathname = usePathname();
  const { issue } = useMondo();

  return (
    // In the window's top right corner on every page. The strip itself lets
    // the pointer through, so /work can be dragged from anywhere.
    <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-16 items-center justify-end">
      <nav className="pointer-events-auto flex items-center gap-4 text-sm sm:gap-5">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={cn(
              "plain hover:text-foreground",
              pathname === link.href
                ? "text-foreground"
                : "text-muted-foreground",
            )}
          >
            {link.label}
          </Link>
        ))}
        {!issue && <ModeToggle />}
        <PlanetToggle />
      </nav>
    </header>
  );
}
