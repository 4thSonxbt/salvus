import type { Metadata } from "next";
import { Rethink_Sans } from "next/font/google";
import "./globals.css";

const rethinkSans = Rethink_Sans({
  weight: ["400"],
  subsets: ["latin"],
  variable: "--font-rethink-sans",
  display: "swap",
});
// Doto is not in Next 14's bundled next/font/google list, so it is loaded
// from Google Fonts directly; --font-doto is referenced by tailwind.config.

export const metadata: Metadata = {
  title: "Salvus — Is your crypto quantum-safe?",
  description:
    "Check whether your BTC, ETH, or SOL wallet is exposed to quantum attacks.",
  openGraph: {
    title: "Salvus — Is your crypto quantum-safe?",
    description:
      "Check whether your BTC, ETH, or SOL wallet is exposed to quantum attacks.",
    type: "website",
    images: [
      {
        url: "/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: "Salvus — Know your quantum exposure.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: [
      {
        url: "/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: "Salvus — Know your quantum exposure.",
      },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Doto:wght@400..900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className={`${rethinkSans.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}