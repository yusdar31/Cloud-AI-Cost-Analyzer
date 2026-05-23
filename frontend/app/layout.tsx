import "./globals.css";
import type { Metadata } from "next";
import { AiChatBot } from "./components/AiChatBot"; // Added by Antigravity
import type { ReactNode } from "react";
import { Manrope } from "next/font/google";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CloudCost Analytics",
  description: "AI-powered AWS cost analytics, optimization findings, and recommendation workspace.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={manrope.variable}>
      <body>
        {children}
        <AiChatBot />
      </body>
    </html>
  );
}
