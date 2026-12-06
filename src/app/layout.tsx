import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ShiftNear — Find work nearby", template: "%s | ShiftNear" },
  description: "Find flexible local work around Bengaluru, or connect your business with nearby workers.",
  applicationName: "ShiftNear",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
