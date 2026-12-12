import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ClientProviders } from "../components/ClientProviders";
import "../styles.css";

export const metadata: Metadata = {
  title: "Taxora | Property assessment insights",
  description: "Property assessment insights, made clearer.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body><ClientProviders>{children}</ClientProviders></body>
    </html>
  );
}
