import type { Metadata, Viewport } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/noto-nastaliq-urdu/400.css";
import "@fontsource/noto-nastaliq-urdu/700.css";
import "./globals.css";
import "./components.css";
import { StoreProvider } from "@/lib/store";
import { OfflineBanner } from "@/components/ui";

export const metadata: Metadata = {
  title: "Roshan - Know your units before the bill comes",
  description: "Track meter readings, stay under the 200-unit slab, understand every bill charge and catch billing errors.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1e4fd8" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <StoreProvider>
          <div className="phone">
            <OfflineBanner />
            {children}
          </div>
        </StoreProvider>
      </body>
    </html>
  );
}
