import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

const grotesk = Schibsted_Grotesk({
  subsets: ["latin"],
  weight: ["400", "500", "700", "900"],
  display: "swap",
  variable: "--font-grotesk",
});

export const metadata: Metadata = {
  title: "PDF Chatbot Assistant",
  description: "Ask questions about your PDF documents",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={grotesk.variable}>
      <body>
        {children}
        <Toaster theme="light" position="bottom-right" />
      </body>
    </html>
  );
}
