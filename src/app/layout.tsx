import type { Metadata, Viewport } from "next";
import { Chakra_Petch, Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const chakra = Chakra_Petch({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-chakra",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CZN Rules Matchmaker — pick/ban rooms for Chaos Zero Nightmare",
  description:
    "Create a room, roll random bans, draft units with a friend, and take the exact teams into game. Built for Chaos Zero Nightmare.",
  openGraph: {
    title: "CZN Rules Matchmaker",
    description:
      "Draft Chaos Zero Nightmare units with random bans, class bans and attribute bans.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#06070a",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${inter.variable} ${chakra.variable}`}>
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
