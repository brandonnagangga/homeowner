import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { PwaInstallFab } from "@/components/pwa/pwa-install-fab";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#15803D",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Valley View Township — Resident & Guest Portal",
  description:
    "Mobile-first resident and guest check-in and check-out monitoring system with self-service location tracking and guard-assisted entry.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Valley View Portal",
  },
  icons: {
    icon: [
      { url: "/valley-view-mark.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", type: "image/png" },
    ],
    apple: "/icons/icon-192.png",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body
        className="min-h-full bg-white text-[#1F2937] font-sans"
        suppressHydrationWarning
      >
        <script
          dangerouslySetInnerHTML={{
            __html:
              "window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__deferredPwaPrompt=e;});",
          }}
        />
        {children}
        <PwaInstallFab />
      </body>
    </html>
  );
}
