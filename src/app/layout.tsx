import type { Metadata } from "next";
import "./globals.css";
import { AppProvider } from "@/lib/client/store";
import Gate from "@/components/Gate";

export const metadata: Metadata = {
  title: "Suivi pHARe",
  description: "Suivi confidentiel des situations pHARe",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body className="min-h-screen antialiased">
        <AppProvider>
          <Gate>{children}</Gate>
        </AppProvider>
      </body>
    </html>
  );
}
