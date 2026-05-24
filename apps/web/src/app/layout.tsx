import type { Metadata, Viewport } from "next";
import "./globals.css";
import RootLayoutClient from "./RootLayoutClient";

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
  // (task 3).
  colorScheme: "light",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="mk">
      <body className="bg-gray-50 text-gray-900 antialiased">
        <RootLayoutClient>{children}</RootLayoutClient>
      </body>
    </html>
  );
}
