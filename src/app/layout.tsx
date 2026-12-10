import type { Metadata } from "next";
import { AuthProvider } from "@/context/AuthContext";
import "./globals.css";

export const metadata: Metadata = {
  title: "SteveLips Auto — Multi-Tenant Dealership Operations Platform",
  description:
    "Nigerian car dealership SaaS platform for vehicle inventory, procurement, inspections, CRM, sales, payments, and double-entry accounting.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
