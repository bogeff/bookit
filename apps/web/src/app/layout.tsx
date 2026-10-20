import type { Metadata, Viewport } from "next";
import { Manrope, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import RootLayoutClient from "./RootLayoutClient";
import { THEME_INIT_SCRIPT } from "@/lib/theme";

// Type for the "Night Shift" surfaces (public site, login, internal portal).
// The client portal keeps the default sans stack.
const manrope = Manrope({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-manrope",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Calendra",
  description: "Online appointment booking for businesses in North Macedonia",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#E80819",
  // Lock to light so iOS Safari does not auto-darken sections / apply a white
  // backplate behind the Calendra logo when the device is in dark mode
  // (task 3). Themed surfaces set their own color-scheme on <html>.
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: the inline script below sets the theme class
    // on <html> before React hydrates.
    <html lang="mk" className={`${manrope.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="bg-gray-50 text-gray-900 antialiased">
        <RootLayoutClient>{children}</RootLayoutClient>
      </body>
    </html>
  );
}
