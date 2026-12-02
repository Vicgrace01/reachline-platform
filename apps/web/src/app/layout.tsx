import type { Metadata } from "next";
import "./globals.css";
import "leaflet/dist/leaflet.css";

export const metadata: Metadata = {
  title: "Reachline — Adaptive Coverage Orchestration",
  description: "A manufacturer-led Route-to-Market platform for FMCG market access, channel reach and verified product availability.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
