import type { Metadata, Viewport } from "next";
import { MotionConfig } from "framer-motion";
import "./globals.css";
import NavigationDock from "@/components/layout/NavigationDock";
import ActiveWorkoutBar from "@/components/layout/ActiveWorkoutBar";
import ModalWarmup from "@/components/layout/ModalWarmup";
import { ToastProvider } from "@/components/layout/ToastProvider";
import LayoutContainer from "@/components/layout/LayoutContainer";

export const viewport: Viewport = {
  themeColor: "#0D1510",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "LyftAI — Adaptive Strength Coach",
  description: "Calm, high-contrast strength coaching and effortless set tracking",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "LyftAI",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" translate="no" className="dark bg-[#0D1510]">
      <head>
        <meta name="google" content="notranslate" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;600;700&family=Source+Code+Pro:wght@600;700&family=Wix+Madefor+Display:wght@600;700&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200"
          rel="stylesheet"
        />
      </head>
      <body className="bg-surface text-on-surface font-body antialiased min-h-screen flex flex-col selection:bg-primary-container/30 selection:text-primary">
        <MotionConfig reducedMotion="user">
          <ToastProvider>
            <ModalWarmup />
            <LayoutContainer>
              {children}
            </LayoutContainer>
            <ActiveWorkoutBar />
            <NavigationDock />
          </ToastProvider>
        </MotionConfig>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
                window.addEventListener('load', () => {
                  navigator.serviceWorker.register('/sw.js').catch(console.error);
                });
              }
            `,
          }}
        />
      </body>
    </html>
  );
}
