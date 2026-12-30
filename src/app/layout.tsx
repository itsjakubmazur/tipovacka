import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Anton, Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import { AppExtras } from "@/components/app-extras";
import { NavBar } from "@/components/nav-bar";
import { PushPromptBanner } from "@/components/push/push-prompt-banner";
import { BankAccountPromptBanner } from "@/components/profile/bank-account-prompt-banner";
import { SplashScreen } from "@/components/splash-screen";
import { InstallPrompt } from "@/components/install/install-prompt";
import { ErrorReporter } from "@/components/error-reporter";
import { PageTransition } from "@/components/page-transition";

/** Static stand-in rendered while the real NavBar (which awaits the
 * auth/profile lookup) streams in - keeps the very first HTML flush
 * instant so the splash/loader shows as early as possible. */
function NavBarFallback() {
  return (
    <header className="mat-floating mat-chrome sticky top-0 z-40">
      <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4 lg:max-w-5xl xl:max-w-6xl">
        <Link href="/" className="whitespace-nowrap font-bold tracking-tight text-white">
          OKTAGON <span className="text-accent">GARÁŽ</span>
          <span className="hidden sm:inline"> Tipovačka</span>
        </Link>
      </div>
    </header>
  );
}

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "latin-ext"],
});

/** The display face: a condensed poster type for gala titles, big numbers and
 * Wrapped. latin-ext carries the Czech diacritics. */
const display = Anton({
  variable: "--font-wrapped",
  subsets: ["latin", "latin-ext"],
  weight: "400",
  display: "swap",
});

export const metadata: Metadata = {
  title: "OKTAGON GARÁŽ Tipovačka",
  description: "Tipovačka na galavečery OKTAGON MMA",
  appleWebApp: {
    title: "Tipovačka",
    statusBarStyle: "black",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  // Draw into the notch / home-indicator area so env(safe-area-inset-*) is
  // non-zero - fixed elements (header, bottom nav, kecárna composer) then pad
  // themselves off the Dynamic Island and rounded corners.
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="cs"
      className={`${geistSans.variable} ${geistMono.variable} ${display.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-[100dvh] flex-col bg-background text-foreground">
        <SplashScreen />
        <ErrorReporter />
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false}>
          <Suspense fallback={<NavBarFallback />}>
            <NavBar />
          </Suspense>
          <PushPromptBanner />
          <BankAccountPromptBanner />
          <main className="mx-auto w-full max-w-3xl flex-1 pb-24 md:pb-0 lg:max-w-5xl xl:max-w-6xl">
            <PageTransition>{children}</PageTransition>
          </main>
          <InstallPrompt />
          <Suspense fallback={null}>
            <AppExtras />
          </Suspense>
        </ThemeProvider>
      </body>
    </html>
  );
}
