import type { Metadata } from "next";
import "./globals.css";

// Type: IBM Plex Sans (SIL OFL 1.1, see fonts/OFL.txt), served with the app from globals.css. The two
// files are the unmodified Latin and Latin Extended cuts of the variable font, so Polish letters come
// from the second one and no request goes to a font service.
export const metadata: Metadata = { title: "DocPilot AI · asystent dokumentacji technicznej", description: "Asystent dokumentacji technicznej dla firm. Odpowiedzi z dokładnym wskazaniem źródła.", robots: { index: false, follow: false } };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="pl"><body>{children}</body></html>; }
