import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, IBM_Plex_Serif } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ToastProvider";
import { NotificationsProvider } from "@/lib/notifications-context";
import { I18nProvider } from "@/lib/i18n";
import { headers } from "next/headers";
import { THEME_BOOT } from "@/lib/theme";

const plexSans = IBM_Plex_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-sans",
});

// Page titles, dialog titles and figures only.
const plexSerif = IBM_Plex_Serif({
  subsets: ["latin", "latin-ext"],
  weight: ["500", "600"],
  display: "swap",
  variable: "--font-serif",
});

export const metadata: Metadata = {
  // Shown before the page picks the reader's language (which then sets document.title itself).
  title: "EPR",
  description: "Itorero Peresibiteriyeni mu Rwanda · Église Presbytérienne au Rwanda · Presbyterian Church in Rwanda",
  // EPR's mark: the map of Rwanda and the cross.
  icons: { icon: "/epr/icon.png", shortcut: "/epr/icon.png", apple: "/epr/icon.png" },
  // Lets parish secretaries install the app on a phone and open it without a connection.
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#161D19" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Set by middleware.ts for the Content-Security-Policy; reading it also makes every page
  // render per request, which the nonce needs.
  const nonce = headers().get("x-nonce") ?? undefined;
  return (
    // The theme class is set by THEME_BOOT before React loads, so React must not complain about it.
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Browsers hide the nonce attribute from scripts, so React would report a mismatch. */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className={`${plexSans.variable} ${plexSerif.variable}`}>
        <I18nProvider>
          <ToastProvider>
            <NotificationsProvider>
              {children}
            </NotificationsProvider>
          </ToastProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
