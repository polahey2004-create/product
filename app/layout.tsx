import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { AppShell } from "@/components/app-shell";

const inter = localFont({
  src: "./fonts/InterVariable.woff2",
  variable: "--font-inter-local",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Радар — найди компанию на мероприятие",
  description: "Найди компанию на мероприятие по общим интересам.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ru" className={inter.variable}>
      <body><ThemeProvider><AppShell>{children}</AppShell></ThemeProvider></body>
    </html>
  );
}
