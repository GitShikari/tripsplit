import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Providers } from "@/components/layout/providers";
import { themeInitScript } from "@/components/layout/theme-provider";
import "./globals.css";

const sans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-sans",
});

const siteUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
const description =
  "Plan a multi-stop group trip together, track shared expenses as they happen, and settle up fairly in the fewest payments — even when people join or leave mid-trip.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "TripSplit — plan together, split fairly", template: "%s · TripSplit" },
  description,
  applicationName: "TripSplit",
  openGraph: {
    type: "website",
    siteName: "TripSplit",
    title: "TripSplit — plan together, split fairly",
    description,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "TripSplit: group trip planner and expense splitter" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "TripSplit — plan together, split fairly",
    description,
    images: ["/og.png"],
  },
  appleWebApp: { title: "TripSplit", capable: true, statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfaf7" },
    { media: "(prefers-color-scheme: dark)", color: "#14110f" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={sans.variable} suppressHydrationWarning>
      <head>
        {/* Applies the saved/system theme before first paint to avoid a light flash. */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
