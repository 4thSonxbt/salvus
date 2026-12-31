import type { Metadata } from "next";
import { Rethink_Sans } from "next/font/google";
import "./globals.css";

const rethinkSans = Rethink_Sans({
  weight: ["400"],
  subsets: ["latin"],
  variable: "--font-rethink-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title:
    "Salvus — Check whether your BTC, ETH, L2s, and SOL wallet is exposed to quantum attacks.",
  description:
    "Check whether your BTC, ETH, L2s (Base, Arbitrum, Optimism, Polygon), and SOL wallet is exposed to quantum attacks.",
  openGraph: {
    title:
      "Salvus — Check whether your BTC, ETH, L2s, and SOL wallet is exposed to quantum attacks.",
    description:
      "Check whether your BTC, ETH, L2s (Base, Arbitrum, Optimism, Polygon), and SOL wallet is exposed to quantum attacks.",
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
    title:
      "Salvus — Check whether your BTC, ETH, L2s, and SOL wallet is exposed to quantum attacks.",
    description:
      "Check whether your BTC, ETH, L2s (Base, Arbitrum, Optimism, Polygon), and SOL wallet is exposed to quantum attacks.",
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
      </head>
      <body className={`${rethinkSans.variable} antialiased`}>
        {children}
      </body>
    </html>
  );
}