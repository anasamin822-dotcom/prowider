import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  title: "Prowider — lead distribution for Book My Packers",
  description:
    "Customers submit an enquiry once. Prowider validates it, stores it, and routes it to three eligible service providers under quota and fairness rules.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${mono.variable}`}>
      <body>
        <header className="site-header">
          <div className="shell header-inner">
            <a className="brand" href="/">
              <span className="brand-mark" aria-hidden="true">
                <span />
                <span />
              </span>
              <span className="brand-name">Prowider</span>
            </a>
            <nav className="site-nav" aria-label="Primary">
              <a href="/request-service">Request a service</a>
              <a href="/dashboard">Provider dashboard</a>
              <a href="/test-tools">Test tools</a>
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <div className="shell footer-inner">
            <p>Prowider — a lead distribution system built for the Book My Packers full stack assessment.</p>
            <p className="mono">Next.js · PostgreSQL · server-sent events</p>
          </div>
        </footer>
      </body>
    </html>
  );
}
