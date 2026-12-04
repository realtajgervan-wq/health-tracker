import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { TabBar } from "@/components/nav/TabBar";
import { Scenery } from "@/components/scenes/Scenery";

const geistSans = Geist({
  variable: "--font-geist-sans",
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
      className={`${geistSans.variable} h-full antialiased`}
    >
      {/* Bottom padding clears the floating tab bar (56px capsule + 8px gap)
          with room to spare, so the last row never sits under it. */}
      <body className="min-h-full flex flex-col pb-[calc(env(safe-area-inset-bottom)+96px)]">
        <Providers>
          {/* One real landscape photo per tab, fixed behind everything. */}
          <Scenery />
          {children}
          <TabBar />
        </Providers>
      </body>
    </html>
  );
}
