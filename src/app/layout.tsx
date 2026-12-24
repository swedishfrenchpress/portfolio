import { ConsoleGreeting } from "@/components/console-greeting";
import { EcashEgg } from "@/components/ecash-egg";
import { Header } from "@/components/header";
import { MondoProvider } from "@/components/mondo/mondo-provider";
import { MondoBottom, MondoTop } from "@/components/mondo/mondo-slots";
import { SiteToaster } from "@/components/site-toaster";
import { ThemeColor } from "@/components/theme-color";
import { ThemeProvider } from "@/components/theme-provider";
import { DATA } from "@/data/resume";
import { cn } from "@/lib/utils";
import { Analytics } from "@vercel/analytics/next";
import { GeistSans } from "geist/font/sans";
import { GeistPixelSquare } from "geist/font/pixel";
import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(DATA.url),
  title: {
    default: DATA.name,
    template: `%s | ${DATA.name}`,
  },
  description: `${DATA.description} ${DATA.tagline}`,
  openGraph: {
    title: `${DATA.name}`,
    description: `${DATA.description} ${DATA.tagline}`,
    url: DATA.url,
    siteName: `${DATA.name}`,
    locale: "en_US",
    type: "website",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  twitter: {
    title: `${DATA.name}`,
    card: "summary_large_image",
  },
  verification: {
    google: "",
    yandex: "",
  },
};

export const viewport: Viewport = {
  // Under the notch and the home bar; every edge pads itself back out with
  // env(safe-area-inset-*), which is 0 without this.
  viewportFit: "cover",
  // The default theme's background; ThemeColor follows the theme from there.
  themeColor: "#171717",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn(GeistSans.variable, GeistPixelSquare.variable)}
    >
      <body
        className={cn(
          "min-h-svh bg-background font-sans antialiased max-w-2xl mx-auto pt-28 sm:pt-48 pb-24 px-6"
        )}
      >
        <div className="scroll-progress" aria-hidden="true" />
        <ConsoleGreeting />
        <EcashEgg />
        <ThemeProvider attribute="class" defaultTheme="dark">
          <MondoProvider>
            <ThemeColor />
            <Header />
            <MondoTop />
            {children}
            <MondoBottom />
            <SiteToaster />
          </MondoProvider>
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
