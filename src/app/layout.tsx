import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Inter (SIL OFL 1.1, see fonts/OFL.txt), cut down to Latin with Polish letters and served with the app:
// the same type on Windows, macOS and in screenshots, and no request to a font service.
const inter = localFont({ src: "./fonts/InterVariable-latin.woff2", weight: "100 900", display: "swap", variable: "--font-inter" });

export const metadata: Metadata = { title: "DocPilot AI · asystent dokumentacji technicznej", description: "Asystent dokumentacji technicznej dla firm. Odpowiedzi z dokładnym wskazaniem źródła.", robots: { index: false, follow: false } };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="pl" className={inter.variable}><body>{children}</body></html>; }
