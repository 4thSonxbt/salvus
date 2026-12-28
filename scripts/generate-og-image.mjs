// Generates public/opengraph-image.png (1200x630) using Next's built-in
// @vercel/og ImageResponse. The compiled bundle has a Windows path bug
// (fileURLToPath(join(import.meta.url, ...))), so we register the
// source-patching loader hook from scripts/og-loader.mjs first.
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import { writeFileSync, mkdirSync } from "node:fs";

register(new URL("./og-loader.mjs", import.meta.url).href);

const { ImageResponse } = await import("next/og.js");

const el = {
  type: "div",
  props: {
    style: {
      width: "100%",
      height: "100%",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      background:
        "linear-gradient(180deg, #87CEFA 0%, #E0F2FE 45%, #FFFFFF 100%)",
      fontFamily: "sans-serif",
    },
    children: [
      {
        type: "div",
        props: {
          style: {
            background: "#E0F2FE",
            color: "#0284C7",
            fontSize: 28,
            fontWeight: 600,
            padding: "10px 28px",
            borderRadius: 9999,
            marginBottom: 32,
          },
          children: "BTC · ETH · SOL",
        },
      },
      {
        type: "div",
        props: {
          style: {
            fontSize: 88,
            fontWeight: 700,
            color: "#0F172A",
            marginBottom: 20,
          },
          children: "QuantumSafe Check",
        },
      },
      {
        type: "div",
        props: {
          style: { fontSize: 40, color: "#64748B", marginBottom: 80 },
          children: "Is your crypto quantum-safe?",
        },
      },
      {
        type: "div",
        props: {
          style: {
            position: "absolute",
            bottom: 48,
            fontSize: 32,
            fontWeight: 600,
            color: "#0284C7",
            letterSpacing: 4,
          },
          children: "BTC · ETH · SOL",
        },
      },
    ],
  },
};

const res = new ImageResponse(el, { width: 1200, height: 630 });
const buf = Buffer.from(await res.arrayBuffer());
mkdirSync(new URL("../public", import.meta.url), { recursive: true });
writeFileSync(new URL("../public/opengraph-image.png", import.meta.url), buf);
console.log(`wrote public/opengraph-image.png (${buf.length} bytes)`);