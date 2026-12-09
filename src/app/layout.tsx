import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "DocPilot AI — wiedza, która pracuje", description: "Asystent dokumentacji technicznej dla firm. Odpowiedzi z dokładnym wskazaniem źródła.", robots: { index: false, follow: false } };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="pl"><body>{children}</body></html>; }
