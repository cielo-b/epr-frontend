import type { Metadata } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ToastProvider";
import { NotificationsProvider } from "@/lib/notifications-context";
import { I18nProvider } from "@/lib/i18n";

const plexSans = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  // Shown before the page picks the reader's language (which then sets document.title itself).
  title: "EPR",
  description: "Itorero Peresibiteriyeni mu Rwanda · Église Presbytérienne au Rwanda · Presbyterian Church in Rwanda",
  icons: {
    icon: '/img/logo.png',
    shortcut: '/img/logo.png',
    apple: '/img/logo.png',
    other: {
      rel: 'apple-touch-icon-precomposed',
      url: '/img/logo.png',
    },
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={plexSans.className}>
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
