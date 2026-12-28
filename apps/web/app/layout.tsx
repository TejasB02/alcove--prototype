import type { Metadata, Viewport } from "next";
import type { CSSProperties, ReactNode } from "react";
import { palette } from "@alcove/core";
import { AppShell } from "@/components/AppShell";
import "@fontsource-variable/cabin";
import "@fontsource/libre-caslon-text/400.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Alcove+ | Independent furniture, true to scale",
  description: "See independent makers' furniture in your own room, at its real size.",
};
export const viewport: Viewport = { themeColor: "#ffffff" };

// Makes each brand colour available to the stylesheet, such as var(--claret).
const colours = Object.fromEntries(Object.entries(palette).map(([name, value]) => [`--${name}`, value])) as CSSProperties;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB" style={colours}>
      <body><AppShell>{children}</AppShell></body>
    </html>
  );
}
