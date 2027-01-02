// Generates public/og-salvus.png (1200x630) — white fintech-style share card.
// Uses Next's built-in @vercel/og ImageResponse. The compiled bundle has a
// Windows path bug (fileURLToPath(join(import.meta.url, ...))), so we register
// the source-patching loader hook from scripts/og-loader.mjs first.
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";

register(new URL("./og-loader.mjs", import.meta.url).href);

const { ImageResponse } = await import("next/og.js");

// Local chain logos inlined as data URIs (satori cannot resolve /public paths).
function dataUri(file, mime) {
  const b = readFileSync(new URL(`../public/logos/${file}`, import.meta.url));
  return `data:${mime};base64,${b.toString("base64")}`;
}
const CHAINS = [
  { name: "BTC", src: dataUri("bitcoin.png", "image/png") },
  { name: "ETH", src: dataUri("ethereum.png", "image/png") },
  { name: "Base", src: dataUri("base.svg", "image/svg+xml") },
  { name: "Arb", src: dataUri("arbitrum.jpg", "image/jpeg") },
  { name: "OP", src: dataUri("optimism.png", "image/png") },
  { name: "POL", src: dataUri("polygon.png", "image/png") },
  { name: "SOL", src: dataUri("solana.png", "image/png") },
];

const INK = "#090E1A";
const SLATE = "#64748B";
const COBALT = "#2563EB";

function tile(chain) {
  return {
    type: "div",
    props: {
      style: {
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        width: 128,
        height: 120,
        background: "#FFFFFF",
        border: "1px solid #E5EAF2",
        borderRadius: 20,
        boxShadow: "0 1px 3px rgba(15,23,42,0.06)",
      },
      children: [
        {
          type: "img",
          props: { src: chain.src, width: 44, height: 44, style: { borderRadius: 22 } },
        },
        {
          type: "div",
          props: {
            children: chain.name,
            style: { fontSize: 20, fontWeight: 600, color: SLATE },
          },
        },
      ],
    },
  };
}

function pill(text) {
  return {
    type: "div",
    props: {
      style: {
        display: "flex",
        alignItems: "center",
        background: "#F1F5F9",
        color: "#334155",
        fontSize: 22,
        fontWeight: 500,
        padding: "10px 22px",
        borderRadius: 9999,
      },
      children: text,
    },
  };
}

const el = {
  type: "div",
  props: {
    style: {
      width: "100%",
      height: "100%",
      display: "flex",
      flexDirection: "column",
      padding: "56px 72px",
      position: "relative",
      overflow: "hidden",
      backgroundColor: "#FFFFFF",
      backgroundImage:
        "radial-gradient(circle at 88% -10%, rgba(37,99,235,0.14) 0%, rgba(37,99,235,0) 42%), radial-gradient(circle at 0% 110%, #F4F8FE 0%, rgba(244,248,254,0) 55%)",
      fontFamily: "sans-serif",
      color: INK,
    },
    children: [
      // Wordmark
      {
        type: "div",
        props: {
          style: { display: "flex", alignItems: "center", gap: 12 },
          children: [
            {
              type: "div",
              props: {
                children: "SALVUS",
                style: {
                  fontSize: 34,
                  fontWeight: 700,
                  letterSpacing: 6,
                  textTransform: "uppercase",
                  color: INK,
                },
              },
            },
            {
              type: "div",
              props: {
                style: { width: 12, height: 12, borderRadius: 6, background: COBALT },
              },
            },
          ],
        },
      },
      // Headline
      {
        type: "div",
        props: {
          style: {
            display: "flex",
            marginTop: 64,
            fontSize: 76,
            fontWeight: 600,
            letterSpacing: -2,
            lineHeight: 1.08,
          },
          children: [
            { type: "div", props: { children: "Know your", style: { color: INK, marginRight: 18 } } },
            { type: "div", props: { children: "quantum", style: { color: COBALT, marginRight: 18 } } },
            { type: "div", props: { children: "exposure.", style: { color: INK } } },
          ],
        },
      },
      // Subline
      {
        type: "div",
        props: {
          children:
            "Check whether a BTC, ETH, L2, or SOL public key is already exposed on-chain.",
          style: { marginTop: 22, fontSize: 28, color: SLATE, letterSpacing: 0 },
        },
      },
      // Trust pills
      {
        type: "div",
        props: {
          style: { display: "flex", gap: 16, marginTop: 34 },
          children: [
            pill("Public address only"),
            pill("No wallet connection"),
            pill("Never asks for a seed phrase"),
          ],
        },
      },
      // Chain strip
      {
        type: "div",
        props: {
          style: {
            display: "flex",
            gap: 18,
            marginTop: "auto",
            marginBottom: 64,
          },
          children: CHAINS.map(tile),
        },
      },
      // Footer line
      {
        type: "div",
        props: {
          style: {
            position: "absolute",
            bottom: 40,
            left: 72,
            right: 72,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          },
          children: [
            {
              type: "div",
              props: {
                children: "BTC · ETH · L2s · SOL",
                style: { fontSize: 22, fontWeight: 600, color: SLATE, letterSpacing: 2 },
              },
            },
            {
              type: "div",
              props: {
                children: "salvus-ochre.vercel.app",
                style: { fontSize: 22, fontWeight: 600, color: COBALT, letterSpacing: 1 },
              },
            },
          ],
        },
      },
    ],
  },
};

const res = new ImageResponse(el, { width: 1200, height: 630 });
const buf = Buffer.from(await res.arrayBuffer());
mkdirSync(new URL("../public", import.meta.url), { recursive: true });
writeFileSync(new URL("../public/og-salvus.png", import.meta.url), buf);
console.log(`wrote public/og-salvus.png (${buf.length} bytes)`);
