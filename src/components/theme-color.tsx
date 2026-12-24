"use client";

import { useMondo } from "@/components/mondo/mondo-provider";
import { useTheme } from "next-themes";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** The page's own background in each theme, as in globals.css. */
export const THEME_COLOR = { light: "#ffffff", dark: "#171717", mondo: "#000000" };

/**
 * Keeps the browser's own bars in the page's colour. The theme is a class, not
 * the system setting, so a media query on the tag would match the wrong one.
 */
export function ThemeColor() {
  const { resolvedTheme } = useTheme();
  const { issue } = useMondo();
  const pathname = usePathname();

  useEffect(() => {
    const color = issue ? THEME_COLOR.mondo : resolvedTheme === "light" ? THEME_COLOR.light : THEME_COLOR.dark;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
  }, [issue, resolvedTheme, pathname]);

  return null;
}
