import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Resident Portal — Check-In and Check-Out Monitoring System",
  description:
    "QR code resident and guest check-in and check-out monitoring system with location verification.",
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
        {children}
      </body>
    </html>
  );
}
