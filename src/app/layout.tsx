import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { TabBar } from "@/components/nav/TabBar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Health Tracker",
  description: "Macros, micronutrients, biometrics, and health goals",
  // Safari uses apple-touch-icon for Add to Home Screen; Next injects the tag.
  icons: {
    apple: "/icons/apple-icon-180.png",
  },
};

export const viewport: Viewport = {
  // Matches --bg so the status bar blends into the app.
  themeColor: "#090C12",
  // Draw under the notch/home indicator; chrome pads itself with
  // env(safe-area-inset-*) instead.
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      {/* Bottom padding clears the floating tab bar: 64px capsule + 8px gap +
          the raised Log button + breathing room, above the home indicator. */}
      <body className="min-h-full flex flex-col pb-[calc(env(safe-area-inset-bottom)+104px)]">
        <Providers>
          {children}
          <TabBar />
        </Providers>
      </body>
    </html>
  );
}
