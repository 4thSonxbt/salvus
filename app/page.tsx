"use client";

import { useEffect, useRef, useState } from "react";
import { lookupAddress, type LookupResult } from "../lib/chain-query";
import {
  assessRisk,
  EVM_MIGRATION_ADVICE,
  EVM_PARTIAL_FAILURE_MESSAGE,
  SPENT_BTC_EXPLANATION,
  SPENT_BTC_MIGRATION_ADVICE,
  INVALID_ADDRESS_REASON,
  INVALID_ADDRESS_ACTION,
  looksLikeSecretPhrase,
  SECRET_WARNING,
  type Verdict,
} from "../lib/quantum-risk";
import { READINESS, getAverageReadiness } from "../lib/readiness-data";

const HASH_RE = /^#(btc|eth|sol):(.+)$/i;

type View =
  | "dashboard"
  | "calendar"
  | "readiness"
  | "ask"
  | "help"
  | "docs";
type Theme = "light" | "dark";

/* ---------------- Inline icons (lucide-style, no deps) ---------------- */

function Icon({
  d,
  className = "h-4 w-4",
  strokeWidth = 2,
}: {
  d: React.ReactNode;
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {d}
    </svg>
  );
}

const icons = {
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  bars: (
    <>
      <path d="M5 20v-9" />
      <path d="M12 20V4" />
      <path d="M19 20v-6" />
    </>
  ),
  refresh: (
    <>
      <path d="M6 13.5V10a2.5 2.5 0 0 1 2.5-2.5H15" strokeWidth="2.4" />
      <path d="M18 10.5V14a2.5 2.5 0 0 1-2.5 2.5H9" strokeWidth="2.4" />
      <polygon
        points="14.6,4.7 20.2,7.5 14.6,10.3"
        fill="currentColor"
        stroke="none"
      />
      <polygon
        points="9.4,13.7 3.8,16.5 9.4,19.3"
        fill="currentColor"
        stroke="none"
      />
    </>
  ),
  layers: (
    <>
      <path d="M12 2 2 7l10 5 10-5-10-5z" />
      <path d="M2 12l10 5 10-5" />
      <path d="M2 17l10 5 10-5" />
    </>
  ),
  arrowLeft: (
    <>
      <path d="M19 12H5" />
      <path d="M11 18l-6-6 6-6" />
    </>
  ),
  chat: (
  <>
    {/* Single outlined bubble with bottom-left tail; dots are solid fills. */}
    <path
      d="M6 4h11.5a2.5 2.5 0 0 1 2.5 2.5v7a2.5 2.5 0 0 1-2.5 2.5h-7.1l-3.7 3.4-0.6-3.4H6a2.5 2.5 0 0 1-2.5-2.5v-7A2.5 2.5 0 0 1 6 4z"
      strokeWidth="1.9"
    />
    <circle cx="8" cy="10.5" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="11.75" cy="10.5" r="1.3" fill="currentColor" stroke="none" />
    <circle cx="15.5" cy="10.5" r="1.3" fill="currentColor" stroke="none" />
  </>
),
  chevronsLeft: (
    <>
      <path d="M11 17l-5-5 5-5" />
      <path d="M16 17l-5-5 5-5" />
      <path d="M21 17l-5-5 5-5" />
    </>
  ),
  chevronsRight: (
    <>
      <path d="M13 7l5 5-5 5" />
      <path d="M8 7l5 5-5 5" />
      <path d="M3 7l5 5-5 5" />
    </>
  ),
  dashboard: (
    <>
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M8 2v4M16 2v4M3 9h18" />
    </>
  ),
  integrations: (
    <>
      <path d="M9 3v5M15 3v5" />
      <rect x="5" y="8" width="14" height="8" rx="2" />
      <path d="M12 16v5" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" />
    </>
  ),
  chevron: <path d="M8 9l4 4 4-4" />,
  help: (
    <>
      <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
      <rect x="3" y="14" width="4" height="6" rx="2" />
      <rect x="17" y="14" width="4" height="6" rx="2" />
      <path d="M19 20v1a2 2 0 0 1-2 2h-3" />
      <circle cx="12.5" cy="22.5" r="1.5" />
    </>
  ),
  docs: (
    <>
      <path
        d="M13.5 3H7a2.5 2.5 0 0 0-2.5 2.5v13A2.5 2.5 0 0 0 7 21h10a2.5 2.5 0 0 0 2.5-2.5V9Z"
        strokeWidth="2.2"
      />
      <path d="M13.5 3v4.5a1.5 1.5 0 0 0 1.5 1.5h4.5" strokeWidth="2.2" />
      <path d="M8.5 12.5h7" strokeWidth="2.2" />
      <path d="M8.5 15h7" strokeWidth="2.2" />
      <path d="M8.5 17.5h7" strokeWidth="2.2" />
    </>
  ),
  calendarSm: (
    <>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M3 9h18M8 2v4M16 2v4" />
    </>
  ),
  spark: (
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
  ),
  shield: (
    <path d="M12 2l8 3.5v5c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11v-5L12 2z" />
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4" />
    </>
  ),
  moon: <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
};

/* ---------------- Nav ---------------- */

const MILESTONES: {
  year: string;
  status: string;
  statusCls: string;
  art: string;
  title: string;
  body: string;
  source?: string;
}[] = [
  {
    year: "2024",
    status: "Finalized",
    statusCls: "bg-safe/15 text-safe",
    art: "standards",
    title: "NIST PQC standards finalized",
    body: "FIPS 203/204/205 (ML-KEM, ML-DSA, SLH-DSA) published as the post-quantum baseline.",
    source: "https://csrc.nist.gov/projects/post-quantum-cryptography",
  },
  {
    year: "2025–2026",
    status: "In development",
    statusCls: "bg-warn/15 text-warn",
    art: "roadmap",
    title: "Migration roadmaps & CSWP 29",
    body: "NIST and industry shift from standard-writing to concrete migration planning timelines.",
    source: "https://nvlpubs.nist.gov/nistpubs/Cswp/nist.cswp.29.pdf",
  },
  {
    year: "2027",
    status: "Projected",
    statusCls: "bg-royal/15 text-royal",
    art: "window",
    title: "Projected post-quantum migration window",
    body: "2027 is a projected industry migration window for major chains to adopt post-quantum signatures. It is not a known Q-Day — no cryptographically relevant quantum computer (CRQC) exists today.",
  },
  {
    year: "Next",
    status: "Emerging",
    statusCls: "bg-royal/15 text-royal",
    art: "fhe",
    title: "FHE / PQC-native chains",
    body: "New networks like Fhenix build confidential compute and PQC-native stacks from day one.",
    source: "https://docs.fhenix.io",
  },
];

type NewsItem = { title: string; link: string; pubDate: string; source: string };

const VERDICT_DOCS = [
  {
    dot: "#DC2626",
    name: "At Risk",
    body: "Public key is already exposed on-chain — Taproot, P2PK, Solana addresses, or any address that has already sent a transaction.",
  },
  {
    dot: "#059669",
    name: "Safe for now",
    body: "Public key has not been revealed on-chain yet — unspent Bitcoin P2PKH/P2WPKH/P2SH/P2WSH, or an Ethereum EOA that has never sent a transaction. Keep watching before you spend.",
  },
  {
    dot: "#7A7F8A",
    name: "No private key",
    body: "The address is a smart contract or PDA — quantum key recovery does not apply.",
  },
  {
 dot: "#64748B",
 name: "Invalid address",
 body: "Rejected before any chain lookup — bad format or checksum (bech32/bech32m checksum, Base58Check, hex length). Salvus never guesses safe on an invalid address.",
},
{
 dot: "#F59E0B",
 name: "Couldn't verify",
    body: "Couldn't verify — the lookup could not confirm this address. If it's a supported chain (BTC, ETH, L2s, or SOL), try again. If it's an unsupported chain such as Tron, use a BTC, ETH, L2, or SOL address instead. Salvus never guesses safe — if it cannot verify an address, it says so.",
  },
];

const CHAIN_DOCS = [
  {
    chain: "btc",
    name: "Bitcoin (BTC)",
    note: "Taproot and P2PK expose the key from the moment the address is created, by design; unspent P2PKH/P2WPKH stay hidden behind a hash.",
  },
  {
    chain: "eth",
    name: "Ethereum (ETH)",
    note: "EOAs are exposed after their first send on any EVM network; EIP-7702 delegated EOAs are treated as accounts.",
  },
  {
    chain: "base",
    name: "Base (EVM L2)",
    note: "EVM L2 with the same 0x account model as Ethereum — checked across all five EVM networks.",
  },
  {
    chain: "arbitrum",
    name: "Arbitrum (EVM L2)",
    note: "EVM L2 with the same 0x account model as Ethereum — checked across all five EVM networks.",
  },
  {
    chain: "optimism",
    name: "Optimism (EVM L2)",
    note: "EVM L2 with the same 0x account model as Ethereum — checked across all five EVM networks.",
  },
  {
    chain: "polygon",
    name: "Polygon (EVM L2)",
    note: "EVM L2 with the same 0x account model as Ethereum — checked across all five EVM networks.",
  },
  {
    chain: "sol",
    name: "Solana (SOL)",
    note: "Every Solana address is an Ed25519 public key, so always exposed.",
  },
  {
    chain: "tron",
    name: "Tron (not supported)",
    note: "Tron addresses (starting with T, 34 chars) are never checked or classified as Solana — they report as Couldn't verify.",
  },
];

// Display names for EVM chain ids, so last-seen lists never print raw ids.
const EVM_CHAIN_DISPLAY: Record<string, string> = {
  ethereum: "Ethereum",
  base: "Base",
  arbitrum: "Arbitrum",
  optimism: "Optimism",
  polygon: "Polygon",
};

const TICKER_ITEMS = [
  "NIST ML-DSA finalized",
  "27.1% of BTC supply exposed on-chain",
  "Taproot public keys always visible",
  "2027 migration window",
  "Solana addresses are Ed25519 public keys",
  "EIP-7702 delegated EOAs still exposed",
];

const CHIPS = [
  "What is post-quantum cryptography?",
  "Why is a Taproot address exposed?",
  "What is the 2027 migration window?",
  "How does Salvus check my wallet?",
];

const NAV: { id: View; label: string; icon: React.ReactNode }[] = [
  { id: "dashboard", label: "Dashboard", icon: icons.dashboard },
  { id: "calendar", label: "Quantum Calendar", icon: icons.calendar },
  { id: "readiness", label: "Readiness Index", icon: icons.layers },
  { id: "ask", label: "Ask Salvus", icon: icons.chat },
];

// Every view maps to its own label so the mobile active-view pill never
// falls back to 'Dashboard' for Help Center or Documentation.
const VIEW_LABELS: Record<View, string> = {
  dashboard: "Dashboard",
  calendar: "Quantum Calendar",
  readiness: "Readiness Index",
  ask: "Ask Salvus",
  help: "Help Center",
  docs: "Documentation",
};

/* ---------------- Verdict config ---------------- */

type RingCfg = {
  pct: number | null;
  color: string;
  label: string;
  glow: string;
};

// Single source of truth for the risk model: pct = risk percentage
// (null = show no number). Higher = more exposed.
const RING_CFG: Record<Verdict | "none", RingCfg> = {
  none: { pct: null, color: "#0EA5E9", label: "STANDBY", glow: "" },
  safe_for_now: { pct: 20, color: "#059669", label: "SAFE FOR NOW", glow: "ring-glow-safe" },
  exposed: { pct: 96, color: "#DC2626", label: "AT RISK", glow: "ring-glow-exposed" },
  no_private_key: { pct: null, color: "#7A7F8A", label: "NO PRIVATE KEY", glow: "" },
  unknown: { pct: null, color: "#F59E0B", label: "VERIFY", glow: "ring-glow-verify" },
  invalid: { pct: null, color: "#64748B", label: "INVALID", glow: "" },
};

// The one string every risk-% surface (top card + ring center) renders.
function riskDisplay(verdict: Verdict | null): string {
  if (!verdict) return "—";
  // Safe verdicts never show a numeric risk percentage in the UI.
  if (verdict === "safe_for_now") return "Safe for now";
  const cfg = RING_CFG[verdict];
  if (cfg.pct === null) return verdict === "no_private_key" ? "N/A" : "—";
  return `${cfg.pct}%`;
}


function insightsFor(res: LookupResult, verdict: Verdict): {
  headline: string;
  text: string;
  action: string;
} {
  const chain = res.chain.toUpperCase();
  const taproot =
    res.chain === "btc" && res.address.toLowerCase().startsWith("bc1p");
  switch (verdict) {
    case "invalid":
      return {
        headline: "Invalid address",
        text: INVALID_ADDRESS_REASON,
        action: INVALID_ADDRESS_ACTION,
      };
    case "exposed":
      // P2PK-funded unspent address (e.g. genesis): exposed by funding,
      // not by spending.
      if (res.chain === "btc" && res.p2pkFunded === true) {
        return {
          headline: "At Risk",
          text: "This address was funded by a pay-to-public-key (P2PK) output, so its public key is already on-chain from creation and exposed to future quantum attacks.",
          action: SPENT_BTC_MIGRATION_ADVICE,
        };
      }
      if (res.chain === "sol") {
        return {
          headline: "At Risk",
          text: "Solana wallet addresses are Ed25519 public keys themselves, so every Solana address is inherently exposed.",
          action:
          "Every Solana address is an Ed25519 public key, so exposure is inherent to the chain's current address model. Moving to another Solana address does not remove this exposure.",
        };
      }
      if (taproot) {
        return {
          headline: "At Risk",
          text:
          "Taproot (bc1p…) addresses place the public key directly in the output script by design, so the public key is on-chain from the moment the address is created — exposure does not require spending or using the script path.",
          action:
          "Taproot addresses expose the public key by design. If you want an unexposed Bitcoin address today, use a fresh native SegWit (bc1q) or legacy (1…) address that has never spent — and avoid spending from it until you intend to migrate. Do not use a new Taproot address (bc1p).",
    };
    }
      if (res.chain === "eth") {
        const active = (res.evmDetails ?? [])
    .filter((d) => d.ok && (d.nonce ?? 0) > 0)
    .map((d) => EVM_CHAIN_DISPLAY[d.chain] ?? d.chain);
  const where = active.length
    ? ` Last seen sending transactions on: ${active.join(", ")}.`
    : "";
  return {
    headline: "At Risk",
    // Explanation ends after exposure + last-seen info; the move/migrate
    // advice lives only in the recommended next step (action).
    text: `This EVM address has sent transactions, so its public key is already on-chain and exposed across all EVM networks (Ethereum, Base, Arbitrum, Optimism, Polygon).${where}`,
    action: EVM_MIGRATION_ADVICE,
        };
      }
      return {
        headline: "At Risk",
        text: SPENT_BTC_EXPLANATION,
    action: SPENT_BTC_MIGRATION_ADVICE,
      };
    case "safe_for_now":
      if (res.chain === "eth") {
        return {
          headline: "Safe for now",
          text: "This address was checked across Ethereum, Base, Arbitrum, Optimism, and Polygon and has never sent a transaction on any of them, so its public key has never appeared on-chain. It is safe for now — keep watching before you spend.",
          action: "No action needed yet — keep watching before you spend.",
        };
      }
      return {
        headline: "Safe for now",
        text:
          res.chain === "btc"
            ? "This Bitcoin address has not spent any outputs yet, so its public key has never appeared on-chain. It is safe for now — keep watching before you spend."
            : `This ${chain} address has never revealed its public key on-chain, so it is not currently exposed. Keep watching.`,
        action: "No action needed yet — keep watching before you spend.",
      };
    case "no_private_key":
      return {
        headline: "No private key",
        text: "This is a contract or PDA and has no private key, so quantum key-recovery does not apply.",
        action: "No action needed — migration is the contract's concern.",
      };
    default:
      return {
        headline: "Couldn't verify",
        text:
    res.chain === "trx"
      ? "Tron addresses (starting with T, 34 chars) are not currently supported. Salvus supports BTC, ETH/EVM L2s, and SOL."
      : res.chain === "eth" && res.evmPartial
        ? EVM_PARTIAL_FAILURE_MESSAGE
        : "The lookup could not verify this address. Check the format or try again.",
        action:
          res.chain === "trx"
            ? "Use a BTC, ETH, L2, or SOL address."
            : "Retry the check in a moment.",
      };
  }
}


function ThemeToggle() {
 const [dark, setDark] = useState(false);
 useEffect(() => {
  setDark(document.documentElement.dataset.theme === "dark");
 }, []);
 const toggle = () => {
  const next = dark ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try {
   window.localStorage.setItem("salvus-theme", next);
  } catch {}
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", next === "dark" ? "#000000" : "#ffffff");
  setDark(!dark);
 };
 const label = dark ? "Switch to light theme" : "Switch to dark theme";
 return (
  <button
   type="button"
   onClick={toggle}
   aria-label={label}
   title={label}
   className="theme-toggle focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
  >
   {dark ? (
    <svg
     viewBox="0 0 24 24"
     className="h-[18px] w-[18px] text-[#7CA1F3]"
     fill="none"
     stroke="currentColor"
     strokeWidth="1.6"
     strokeLinecap="round"
     aria-hidden="true"
    >
     <circle cx="12" cy="12" r="4" />
     <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4l1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4l1.4-1.4" />
    </svg>
   ) : (
    <svg
     viewBox="0 0 24 24"
     className="h-[18px] w-[18px] text-[#090E1A] dark:text-[rgba(255,255,255,0.86)]"
     fill="none"
     stroke="currentColor"
     strokeWidth="1.6"
     strokeLinecap="round"
     strokeLinejoin="round"
     aria-hidden="true"
    >
     <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
   )}
  </button>
 );
}

function DarkModeMockup() {
 const [previewDark, setPreviewDark] = useState(false);
 useEffect(() => {
  // Reduced motion: keep the mockup static (light), no auto-cycling.
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const id = window.setInterval(() => setPreviewDark((d) => !d), 5000);
  return () => window.clearInterval(id);
 }, []);
 const T = "transition-all duration-500 ease-in-out motion-reduce:transition-none";
 const rows = [
  {
   label: "Quick Check",
   icon: <path d="M12 3l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" />,
  },
  {
   label: "Ask Salvus",
   icon: <path d="M12 4l1.5 4.5L18 10l-4.5 1.5L12 16l-1.5-4.5L6 10l4.5-1.5L12 4z" />,
  },
  {
   label: "Quantum Calendar",
   icon: (
    <>
     <rect x="4" y="6" width="16" height="14" rx="2" />
     <path d="M8 3v5m8-5v5M4 11h16" />
    </>
   ),
  },
  {
   label: "Readiness Index",
   icon: <path d="M5 20V10m7 10V4m7 16v-7" />,
  },
 ];
 return (
  <div
   aria-hidden="true"
   className="flex w-full items-center justify-center gap-3"
  >
   <div
    className={`flex h-[26px] w-12 shrink-0 items-center rounded-full p-[2px] ${T} ${
     previewDark ? "bg-[rgba(37,99,235,0.45)]" : "bg-[#E2E8F0]"
    }`}
   >
    <div
     className={`flex h-[22px] w-[22px] items-center justify-center rounded-full bg-white shadow-sm ${T} ${
      previewDark ? "translate-x-[22px]" : "translate-x-0"
     }`}
    >
     {previewDark ? (
      <svg
       viewBox="0 0 24 24"
       className="h-3 w-3 text-[#7CA1F3]"
       fill="none"
       stroke="currentColor"
       strokeWidth="2"
       strokeLinecap="round"
       strokeLinejoin="round"
      >
       <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      </svg>
     ) : (
      <svg
       viewBox="0 0 24 24"
       className="h-3 w-3 text-[#2563EB]"
       fill="none"
       stroke="currentColor"
       strokeWidth="2"
       strokeLinecap="round"
      >
       <circle cx="12" cy="12" r="4" />
       <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4l1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4l1.4-1.4" />
      </svg>
     )}
    </div>
   </div>
   <div
    className={`w-[150px] shrink-0 rotate-[3deg] space-y-1 rounded-xl border p-2 ${T} ${
     previewDark
      ? "border-[rgba(255,255,255,0.14)] bg-[#0B0B0B]"
      : "border-[#E2E8F0] bg-white"
    }`}
   >
    {rows.map((row) => (
     <div
      key={row.label}
      className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${T} ${
       previewDark ? "bg-[rgba(255,255,255,0.05)]" : "bg-[#F1F5F9]"
      }`}
     >
      <svg
       viewBox="0 0 24 24"
       className={`h-3.5 w-3.5 shrink-0 ${T} ${
        previewDark ? "text-[#7CA1F3]" : "text-[#1D4ED8]"
       }`}
       fill="none"
       stroke="currentColor"
       strokeWidth="1.6"
       strokeLinecap="round"
       strokeLinejoin="round"
      >
       {row.icon}
      </svg>
      <span
       className={`truncate text-[10px] font-medium ${T} ${
        previewDark ? "text-white" : "text-[#090E1A]"
       }`}
      >
       {row.label}
      </span>
     </div>
    ))}
   </div>
  </div>
 );
}

function SidebarThemeRow({ collapsed = false }: { collapsed?: boolean }) {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    setDark(document.documentElement.dataset.theme === "dark");
  }, []);
  const toggle = () => {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem("salvus-theme", next);
    } catch {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", next === "dark" ? "#000000" : "#ffffff");
    setDark(!dark);
  };
  const label = dark ? "Switch to dark theme" : "Switch to light theme";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={label}
      title={collapsed ? "Toggle theme" : label}
      onClick={toggle}
      className={`focus-ring flex items-center rounded-lg py-1.5 text-left text-[13px] text-[#475569] dark:text-[rgba(255,255,255,0.64)] transition-colors hover:bg-active/50 hover:text-fg ${
        collapsed ? "justify-center px-0" : "gap-2.5 px-2.5"
      }`}
    >
      {dark ? (
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4 shrink-0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4l1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4l1.4-1.4" />
        </svg>
      )}
      {!collapsed && (
        <span className="whitespace-nowrap">
          {dark ? "Dark mode" : "Light mode"}
        </span>
      )}
      {!collapsed && (
        <span
          className={`ml-auto flex h-5 w-9 shrink-0 items-center rounded-full p-[2px] transition-colors duration-200 ${
            dark ? "bg-[rgba(37,99,235,0.45)]" : "bg-[#E2E8F0]"
          }`}
        >
          <span
            className={`h-4 w-4 rounded-full bg-white shadow-sm transition-transform duration-200 ${
              dark ? "translate-x-4" : "translate-x-0"
            }`}
          />
        </span>
      )}
    </button>
  );
}function LandingCard({
  title,
  desc,
  eyebrow,
  children,
}: {
  title: string;
  desc: string;
  eyebrow?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="glass-card rounded-2xl p-5">
      <div className="flex min-h-[130px] items-center justify-center pb-4">
        {children}
      </div>
      {eyebrow && (
        <p className="pb-1 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#1E40AF] dark:text-[#7CA1F3]">
          {eyebrow}
        </p>
      )}
      <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">{title}</h3>
      <p className="mt-1 text-xs leading-relaxed text-[#64748B] dark:text-[rgba(255,255,255,0.64)]">{desc}</p>
    </div>
  );
}

// One marquee row: the chain list is duplicated so the -50% loop is seamless.
function MarqueeRow({ chains, reverse = false }: { chains: string[]; reverse?: boolean }) {
  const doubled = [...chains, ...chains];
  return (
    <div className="overflow-hidden rounded-lg">
      <div
        className={
          reverse
            ? "marquee-track marquee-track-reverse"
            : "marquee-track"
        }
      >
        {doubled.map((c, i) => (
          <span
            key={`${c}-${i}`}
            className="mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E5EAF2] dark:border-[rgba(255,255,255,0.14)] bg-white dark:bg-[#0B0B0B]"
          >
            <CoinMark chain={c} size={18} />
          </span>
        ))}
      </div>
    </div>
  );
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

/* ---------------- Coin marks (inline SVG, no deps) ---------------- */

// Rule-based follow-up chips: max 2 short questions per answer topic.
function followUpsFor(answer: string): string[] {
  const a = answer.toLowerCase();
  // Chain-specific topics first; the generic exposure fallback last so an
  // L2 answer never gets Taproot-style follow-ups.
  if (/base|arbitrum|optimism|polygon|evm l2|\bl2\b/.test(a))
    return ["Which EVM chains were checked?", "How do I move to a fresh EVM account?"];
  if (/ethereum|\beoa\b|eip-7702/.test(a))
    return ["How do I migrate to a fresh EOA?", "What is an EIP-7702 EOA?"];
  if (/taproot|bc1p/.test(a))
    return ["Why is Taproot always exposed?", "bc1q vs bc1p — which to use?"];
  if (/p2pkh|p2wpkh|p2sh|p2wsh|spent/.test(a))
    return ["Move to bc1q or 1… address?", "Why is a spent key exposed?"];
  if (/solana|ed25519/.test(a))
    return ["Why is Solana always exposed?"];
  if (/tron|unsupported/.test(a))
    return ["Which chains does Salvus support?"];
  if (/post-quantum|pqc|ml-dsa|slh-dsa/.test(a))
    return ["What are ML-DSA and SLH-DSA?", "When is the migration window?"];
  return ["What is quantum exposure?", "How does Salvus check me?"];
}

const HELP_QA: { q: string; anchor: string }[] = [
  { q: "What does At Risk mean?", anchor: "doc-verdicts" },
  { q: "Which chains does Salvus support?", anchor: "doc-chains" },
  { q: "Why does Salvus never ask for a seed phrase or private key?", anchor: "doc-privacy" },
];

interface SavedCheck {
  chain: string;
  address: string;
  verdict: string;
  label: string;
  riskExposure: string;
  savedAt: number;
}

const CHAIN_LOGOS: Record<string, string> = {
  btc: "/logos/bitcoin.png",
  eth: "/logos/ethereum.png",
  base: "/logos/base.svg",
  arbitrum: "/logos/arbitrum.jpg",
  optimism: "/logos/optimism.png",
  polygon: "/logos/polygon.png",
  sol: "/logos/solana.png",
};

function CoinMark({ chain, size = 16 }: { chain: string; size?: number }) {
  let c = chain.toLowerCase();
  // Readiness ids map onto the canonical coin keys.
  if (c === "bitcoin") c = "btc";
  if (c === "ethereum") c = "eth";
  if (c === "solana") c = "sol";
  const logo = CHAIN_LOGOS[c];
  if (logo) {
    return (
      <img
        src={logo}
        width={size}
        height={size}
        alt=""
        className="shrink-0 rounded-full object-cover"
      />
    );
  }
  // Neutral mark for chains without a logo (e.g. Tron): never fall back to
  // another chain's symbol.
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle cx="12" cy="12" r="12" fill="#64748B" />
      <text
        x="12"
        y="16.5"
        textAnchor="middle"
        fontSize="12"
        fontWeight="700"
        fill="#fff"
        fontFamily="inherit"
      >
        {c.charAt(0).toUpperCase()}
      </text>
    </svg>
  );
}

/* ---------------- Calendar / news thumbnails ---------------- */

function MilestoneArt({ kind }: { kind: string }) {
  return (
    <svg
      width="96"
      height="72"
      viewBox="0 0 96 72"
      aria-hidden="true"
      className="shrink-0 rounded-xl border border-edge"
    >
      <defs>
        <linearGradient id="mv-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1D4ED8" />
          <stop offset="100%" stopColor="#3B82F6" />
        </linearGradient>
      </defs>
      <rect width="96" height="72" fill="url(#mv-bg)" />
      {kind === "standards" && (
        <>
          <path
            d="M48 18l11 5v7.5c0 7-4.7 13-11 15-6.3-2-11-8-11-15V23l11-5z"
            fill="#fff"
            opacity="0.92"
          />
          <path
            d="M10 58c6-4.5 10-4.5 16 0s10 4.5 16 0 10-4.5 16 0 10 4.5 16 0"
            stroke="#fff"
            strokeOpacity="0.55"
            strokeWidth="2"
            fill="none"
          />
        </>
      )}
      {kind === "roadmap" && (
        <>
          <circle cx="30" cy="28" r="5" fill="#fff" opacity="0.92" />
          <circle cx="64" cy="20" r="4" fill="#fff" opacity="0.7" />
          <circle cx="58" cy="48" r="5" fill="#fff" opacity="0.82" />
          <path
            d="M34.5 30L60 21.5M34 31.5l20 14"
            stroke="#fff"
            strokeOpacity="0.6"
            strokeWidth="2"
          />
        </>
      )}
      {kind === "window" && (
        <>
          <circle
            cx="48"
            cy="36"
            r="16"
            fill="none"
            stroke="#fff"
            strokeOpacity="0.85"
            strokeWidth="3"
            strokeDasharray="4 4"
          />
          <path
            d="M48 27v9l6.5 4.5"
            stroke="#fff"
            strokeWidth="2.5"
            strokeLinecap="round"
            fill="none"
          />
        </>
      )}
      {kind === "fhe" && (
        <>
          <path
            d="M48 16l17 9.5v19L48 54l-17-9.5v-19L48 16z"
            fill="none"
            stroke="#fff"
            strokeOpacity="0.85"
            strokeWidth="2"
          />
          <path
            d="M31 25.5L48 35l17-9.5M48 35v19"
            stroke="#fff"
            strokeOpacity="0.6"
            strokeWidth="2"
          />
        </>
      )}
    </svg>
  );
}


function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-[0.05em] text-[#1E40AF] dark:text-[#7CA1F3]">
      {children}
    </p>
  );
}

/* ---------------- Small blocks ---------------- */

function DeltaPill({ up, text }: { up: boolean; text: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-edge bg-pill px-2.5 py-1 text-[11px] text-faint">
      <span
        className={`h-1.5 w-1.5 rounded-full ${up ? "bg-safe" : "bg-danger"}`}
        aria-hidden="true"
      />
      {text}
    </span>
  );
}

function Card({
  children,
  className = "",
  id,
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <div
      id={id}
      className={`rounded-2xl border border-[#E2E8F0] dark:border-[rgba(255,255,255,0.10)] bg-card shadow-[0_2px_10px_rgba(15,23,42,0.03)] ${className}`}
    >
      {children}
    </div>
  );
}

function PillButton({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="focus-ring inline-flex items-center gap-1.5 rounded-full border-[#E2E8F0] dark:border-[rgba(255,255,255,0.10)] bg-white dark:bg-[#0B0B0B] px-3 py-1.5 text-sm text-[#475569] dark:text-[rgba(255,255,255,0.64)] transition-colors hover:border-edge hover:text-fg"
    >
      {children}
    </button>
  );
}

/* Sidebar label that clips + fades so text never pops during the width transition. */
function SideLabel({
  collapsed,
  className = "",
  children,
}: {
  collapsed: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={
        "overflow-hidden whitespace-nowrap transition-opacity duration-200 " +
        (collapsed ? "w-0 opacity-0" : "w-auto opacity-100 delay-150") +
        (className ? " " + className : "")
      }
    >
      {children}
    </span>
  );
}

/* ---------------- Tick ring (48 radial ticks) ---------------- */

function TickRing({ verdict }: { verdict: Verdict | null }) {
  const cfg = RING_CFG[verdict ?? "none"];
  const TICKS = 48;
  const reduced = usePrefersReducedMotion();
  // Null pct (standby / verify / no key) leaves the gauge empty.
  const target = cfg.pct ?? 0;
  // Sweep the active ticks 0 → target with ease-out, and count the number.
  const [animPct, setAnimPct] = useState(0);
  const animFrom = useRef(0);
  useEffect(() => {
    if (reduced) {
      animFrom.current = target;
      setAnimPct(target);
      return;
    }
    const from = animFrom.current;
    const start = performance.now();
    const dur = 800;
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      setAnimPct(from + (target - from) * eased);
      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        animFrom.current = target;
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced]);
  const lit = Math.round((TICKS * animPct) / 100);
  const labelColor = verdict ? cfg.color : "#64748B";
  return (
    <div className={`relative mx-auto h-40 w-40 ${cfg.glow}`}>
      <svg viewBox="0 0 176 176" className="h-full w-full" aria-hidden="true">
        {Array.from({ length: TICKS }).map((_, i) => (
          <rect
            key={i}
            x="86.75"
            y="6"
            width="2.5"
            height="15"
            rx="1.25"
            // Open arc: 250° sweep with the gap centered at the bottom.
            transform={`rotate(${235 + (i * 250) / (TICKS - 1)} 88 88)`}
            fill={i < lit ? cfg.color : "var(--ring-inactive)"}
            style={
              i < lit
                ? { filter: `drop-shadow(0 0 4px ${cfg.color}66)` }
                : undefined
            }
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-center">
        <Icon d={icons.shield} className="h-5 w-5 text-fg" />
        {verdict === "safe_for_now" ? (
          <p
            className="font-bold text-lg uppercase leading-tight tracking-tight"
            style={{ color: cfg.color }}
          >
            SAFE FOR NOW
          </p>
        ) : (
          <p className="font-bold text-3xl leading-none tracking-tight tabular-nums text-[#090E1A] dark:text-white">
            {cfg.pct === null ? riskDisplay(verdict) : `${Math.round(animPct)}%`}
          </p>
        )}
        {verdict !== "safe_for_now" && (
          <p
            className="text-[10px] uppercase tracking-[0.14em]"
            style={{ color: labelColor }}
          >
            {cfg.label}
          </p>
        )}
      </div>
    </div>
  );
}

/* ---------------- Trend chart ---------------- */

function TrendChart({ theme = "light" }: { theme?: Theme }) {
  // Exposure trajectory 2024 → 2027 (illustrative decline toward migration)
  const W = 640;
  const H = 200;
  const pts: [number, number][] = [
    [0, 120], [90, 112], [180, 118], [270, 100], [360, 92],
    [450, 78], [540, 60], [632, 46],
  ];
  // Smooth cubic-bezier path (Catmull-Rom → Bézier conversion).
  let path = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    path += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0]},${p2[1]}`;
  }
  const area = `${path} L${W},${H} L0,${H} Z`;
  const last = pts[pts.length - 1];
  const gridY = [30, 70, 110, 150, 190];
  return (
    <div className="relative mt-5">
      <svg viewBox={`0 0 ${W} ${H + 8}`} className="h-48 w-full sm:h-56">
        <defs>
          <linearGradient id="areaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={theme === "dark" ? "#2563EB" : "#1D4ED8"} stopOpacity={theme === "dark" ? 0.28 : 0.14} />
            <stop offset="100%" stopColor={theme === "dark" ? "#2563EB" : "#1D4ED8"} stopOpacity="0" />
          </linearGradient>
        </defs>
        {gridY.map((y) => (
          <line key={y} x1="0" x2={W} y1={y} y2={y} stroke="var(--svg-border)" strokeWidth="1" />
        ))}
        {/* 2027 migration window */}
        <line
          x1={last[0]}
          x2={last[0]}
          y1="0"
          y2={H}
          stroke="#1D4ED8"
          strokeOpacity="0.35"
          strokeWidth="1"
          strokeDasharray="4 4"
        />
        <path d={area} fill="url(#areaFill)" />
        <path
 d={path}
 fill="none"
 stroke="var(--chart-line)"
 strokeWidth="2"
 strokeLinecap="round"
 className="trend-line"
/>
        {/* static endpoint halo */}
        <circle cx={last[0]} cy={last[1]} r="9" fill="#1D4ED8" opacity="0.15" />
        <circle cx={last[0]} cy={last[1]} r="4" fill="#1D4ED8" stroke="rgb(var(--card))" strokeWidth="2" />
      </svg>
      {/* floating tooltip */}
      <div className="absolute right-6 top-4 rounded-xl border border-[#E2E8F0] dark:border-[rgba(255,255,255,0.10)] bg-white dark:bg-[#0B0B0B] px-3 py-2 shadow-[0_2px_8px_rgba(15,23,42,0.08)]">
        <p className="text-[11px] text-faint">2027</p>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold">
          <span className="h-1.5 w-1.5 rounded-full bg-warn" aria-hidden="true" />
          PQC migration window
        </p>
      </div>
      {/* x-axis */}
      <div className="relative mt-2 h-8">
        <div className="flex justify-between text-[11px] text-faint">
          <span>2024</span>
          <span>2025</span>
          <span>2026</span>
          <span className="invisible">2027</span>
        </div>
        <span className="absolute -top-1 right-0 rounded-full bg-fg px-3 py-1 text-[11px] text-night shadow">
          2027
        </span>
      </div>
    </div>
  );
}


/* ---------------- Main page ---------------- */

export default function Home() {
  const [view, setView] = useState<View>("dashboard");
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LookupResult | null>(null);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  // Saved checks are browser-only and survive Refresh Salvus.
  const SAVED_KEY = "salvus-saved-checks";
  const [savedChecks, setSavedChecks] = useState<SavedCheck[]>([]);
  const [linkCopied, setLinkCopied] = useState(false);
  // Docs section highlight (Help Center common questions).
  const [docHighlight, setDocHighlight] = useState<string | null>(null);
  // Landing footer terms modal.
  const [gateTermsOpen, setGateTermsOpen] = useState(false);
  const docHighlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SAVED_KEY);
      if (raw) setSavedChecks(JSON.parse(raw) as SavedCheck[]);
    } catch {
      /* corrupted storage: start empty */
    }
  }, []);
  function persistSaved(next: SavedCheck[]) {
    setSavedChecks(next);
    try {
      window.localStorage.setItem(SAVED_KEY, JSON.stringify(next));
    } catch {
      /* storage blocked: keep in-memory only */
    }
  }
  function toggleSaved() {
    if (!result || !verdict) return;
    const key = `${result.chain}:${result.address}`;
    const existing = savedChecks.find(
      (s) => `${s.chain}:${s.address}` === key
    );
    if (existing) {
      persistSaved(savedChecks.filter((s) => s !== existing));
      return;
    }
    const entry: SavedCheck = {
      chain: result.chain,
      address: result.address,
      verdict,
      label: RING_CFG[verdict]?.label ?? verdict,
      riskExposure: riskDisplay(verdict),
      savedAt: Date.now(),
    };
    persistSaved([entry, ...savedChecks].slice(0, 20));
  }
  // Share opens the deep link (auto-runs the check); navigator.share on
  // mobile, clipboard copy everywhere else.
  async function shareResult() {
    if (!result) return;
    const url = `${window.location.origin}${window.location.pathname}#${result.chain}:${result.address}`;
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ url });
        return;
      } catch {
        /* dismissed or unsupported: fall back to clipboard */
      }
    }
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      return;
    }
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 1500);
  }
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const [addrCount, setAddrCount] = useState(1340);
  const [modalOpen, setModalOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [spinning, setSpinning] = useState(false);
  // Landing gate: null = undetermined (first paint), false = show gate.
  const [gatePassed, setGatePassed] = useState<boolean | null>(null);
  // Landing-only sub-views (Docs/Help) that never pass the gate.
  const [landingSubView, setLandingSubView] = useState<"docs" | "help" | null>(null);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [newsUpdatedAt, setNewsUpdatedAt] = useState<string | null>(null);
  const [newsBusy, setNewsBusy] = useState(false);
  const [readinessFilter, setReadinessFilter] = useState<
    "All" | "L1" | "L2" | "PQC-native"
  >("All");
  const [newsError, setNewsError] = useState(false);
  const [messages, setMessages] = useState<
    { role: "user" | "salvus"; text: string }[]
  >([]);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  function copyAnswer(idx: number, text: string) {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedIdx(idx);
    window.setTimeout(() => setCopiedIdx((c) => (c === idx ? null : c)), 1500);
  }
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);
  const [aiLive, setAiLive] = useState<boolean | null>(null);
  const chatAbort = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Typewriter state: which message index is being revealed and how far.
  const [typed, setTyped] = useState<{ idx: number; n: number } | null>(null);
  const typeTimer = useRef<number | null>(null);
  const msgCountRef = useRef(0);
  const reduceMotion = useRef(false);

  useEffect(() => {
    reduceMotion.current = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
  }, []);

  function cancelTyping() {
    if (typeTimer.current !== null) {
      window.clearInterval(typeTimer.current);
      typeTimer.current = null;
    }
    setTyped(null);
  }

  // Reveal `full` progressively inside message `idx`; instant when the user
  // prefers reduced motion.
  function startTyping(idx: number, full: string) {
    cancelTyping();
    if (reduceMotion.current || !full) return;
    const len = full.length;
    const step = Math.max(1, Math.ceil(len / 150));
    let n = 0;
    setTyped({ idx, n: 0 });
    typeTimer.current = window.setInterval(() => {
      n = Math.min(len, n + step);
      setTyped({ idx, n });
      if (n >= len) cancelTyping();
    }, 16);
  }

  async function sendQuestion(q: string) {
    const text = q.trim();
    if (!text || sending) return;
    chatAbort.current?.abort();
    cancelTyping();// Recent conversation so follow-ups like "Why is that?" keep context

    // (capped to the last 10 turns for token/cost control).

    const history = messages

      .filter((mm) => !mm.text.startsWith("Connection problem"))

      .slice(-10)

      .map((mm) => ({

        role: mm.role === "user" ? "user" : "assistant",

        content: mm.text,

      }));


    const ctrl = new AbortController();
    chatAbort.current = ctrl;
    setQuestion("");
    msgCountRef.current += 1;
    setMessages((m) => [...m, { role: "user", text }]);
    setSending(true);
    try {
      const res = await fetch("/api/ask-salvus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: text, history }),
        signal: ctrl.signal,
      });
      const data = await res.json();
      setAiLive(Boolean(data.live));
      const idx = msgCountRef.current;
      msgCountRef.current += 1;
      const answer = data.answer ?? "Sorry, I couldn't answer that.";
      setMessages((m) => [...m, { role: "salvus", text: answer }]);
      startTyping(idx, answer);
    } catch {
      if (ctrl.signal.aborted) return; // refreshed mid-flight: drop silently
      msgCountRef.current += 1;
      setMessages((m) => [
        ...m,
        { role: "salvus", text: "Connection problem — please try again." },
      ]);
    } finally {
      if (chatAbort.current === ctrl) chatAbort.current = null;
      setSending(false);
    }
  }

  // Live news for the Quantum Calendar tab.
  async function loadNews() {
    setNewsError(false);
    setNewsBusy(true);
    try {
      const res = await fetch("/api/quantum-news", { cache: "no-store" });
      const data = await res.json();
      // Replace the list wholesale so old headlines clear path for new ones.
      if (Array.isArray(data)) {
        setNews(data);
        setNewsUpdatedAt(
          new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        );
      }
    } catch {
      setNewsError(true);
    } finally {
      setNewsBusy(false);
    }
  }
  useEffect(() => {
    if (view === "calendar") loadNews();
  }, [view]);
  // Auto-refresh every 5 minutes while the app is open, plus whenever the
  // browser tab becomes visible again.
  useEffect(() => {
    const id = window.setInterval(() => loadNews(), 300_000);
    function onVisible() {
      if (document.visibilityState === "visible") loadNews();
    }
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  
  // Scroll reveal: arm the hidden state after mount, then fade each .reveal
// element up once it enters the viewport. A per-effect-run set (not a DOM
// flag) lets re-runs re-observe elements that never revealed. Without
// IntersectionObserver, or under prefers-reduced-motion, everything reveals
// immediately so content can never stay invisible. Below-the-fold cards
// stay hidden until scrolled into view — no auto-reveal timeout.
useEffect(() => {
  document.body.classList.add("reveal-ready");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (typeof IntersectionObserver === "undefined" || reduced) {
    document
      .querySelectorAll<HTMLElement>(".reveal")
      .forEach((el) => el.classList.add("reveal-in-view"));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add("reveal-in-view");
          io.unobserve(e.target);
        }
      }
    },
    { threshold: 0.05, rootMargin: "0px 0px -5% 0px" }
  );
  const observed = new Set<HTMLElement>();
  const arm = (el: HTMLElement) => {
    if (observed.has(el) || el.classList.contains("reveal-in-view")) return;
    observed.add(el);
    const sibs = el.parentElement
      ? Array.from(el.parentElement.children).filter((s) =>
          s.classList.contains("reveal")
        )
      : [];
    const idx = sibs.indexOf(el);
    el.style.transitionDelay = `${Math.min(Math.max(idx, 0) * 60, 180)}ms`;
    io.observe(el);
  };
  const scan = () =>
    document
      .querySelectorAll<HTMLElement>(".reveal:not(.reveal-in-view)")
      .forEach(arm);
   scan();
  const mo = new MutationObserver(scan);
  mo.observe(document.body, { childList: true, subtree: true });
  return () => {
    io.disconnect();
    mo.disconnect();
  };
}, [view, gatePassed]);

// Count-up for reference stats. First paint keeps final values (no
  // hydration/layout jump); the sweep runs once per mount afterwards.
  const [refNums, setRefNums] = useState<{
    addr: string;
    read: string;
    net: string;
  } | null>(null);
  const countedOnce = useRef(false);
  useEffect(() => {
    if (!gatePassed) return;
    if (countedOnce.current || reduceMotion.current) return;
    countedOnce.current = true;
    const addrTarget = addrCount;
    const readTarget = getAverageReadiness();
    const netTarget = 27.1;
    const dur = 2000;
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      setRefNums({
        addr: Math.round(addrTarget * eased).toLocaleString(),
        read: `${(readTarget * eased).toFixed(1)}%`,
        net: `${(netTarget * eased).toFixed(1)}%`,
      });
      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        setRefNums(null);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: count-up runs once per mount with the mount-time addrCount.
  }, [gatePassed]);

  // Readiness Index entrance sweep: scores and bars count up from 0 each
  // time the tab is opened. Theme toggles and Refresh Salvus don't change
  // `view`, so the sweep never re-triggers from those.
  const [readinessProg, setReadinessProg] = useState(0);
  useEffect(() => {
    if (view !== "readiness") return;
    if (reduceMotion.current) {
      setReadinessProg(1);
      return;
    }
    const dur = 1600;
    const start = performance.now();
    let raf = 0;
    setReadinessProg(0);
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      setReadinessProg(t);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [view]);

  // Exposure Score counts up only when a check completes (synced with the
  // ring's 800ms ease-out), never on page load.
  const [scoreAnim, setScoreAnim] = useState<number | null>(null);

  const [activeMetric, setActiveMetric] = useState<string | null>(null);
  const [metricFading, setMetricFading] = useState(false);
  const metricHideTimer = useRef<number | null>(null);
  const metricFadeTimer = useRef<number | null>(null);

  // KPI card highlight: 5s visible, then a ~700ms fade back to default.
  function toggleMetric(id: string) {
    const wasTour = tourTimers.current.length > 0;
    clearTourTimers();
    setKpiFastFade(false);
    if (metricHideTimer.current) window.clearTimeout(metricHideTimer.current);
    if (metricFadeTimer.current) window.clearTimeout(metricFadeTimer.current);
    if (!wasTour && activeMetric === id) {
      setMetricFading(true);
      metricFadeTimer.current = window.setTimeout(() => {
        setActiveMetric(null);
        setMetricFading(false);
      }, 700);
      return;
    }
    setActiveMetric(id);
    setMetricFading(false);
    metricHideTimer.current = window.setTimeout(() => {
      setMetricFading(true);
      metricFadeTimer.current = window.setTimeout(() => {
        setActiveMetric(null);
        setMetricFading(false);
      }, 700);
    }, 5000);
  }

  useEffect(
    () => () => {
      if (metricHideTimer.current) window.clearTimeout(metricHideTimer.current);
      if (metricFadeTimer.current) window.clearTimeout(metricFadeTimer.current);
      tourTimers.current.forEach((t) => window.clearTimeout(t));
    },
    []
  );

  // One-time KPI discoverability tour: after the first completed check, the
  // result modal closing normally walks the three KPI cards through their
  // active state (same visual as a real click) so users discover the
  // highlight + info behavior. Once per session, cancelled by any interaction.
  const KPI_TOUR_KEY = "salvus-kpi-tour-done";
  const tourTimers = useRef<number[]>([]);
  const [kpiFastFade, setKpiFastFade] = useState(false);

  function clearTourTimers() {
    tourTimers.current.forEach((t) => window.clearTimeout(t));
    tourTimers.current = [];
  }
  function cancelTour() {
    clearTourTimers();
    setKpiFastFade(false);
    setActiveMetric(null);
    setMetricFading(false);
  }
  function scheduleKpiTour() {
    if (window.sessionStorage.getItem(KPI_TOUR_KEY) === "1") return;
    if (reduceMotion.current) {
      window.sessionStorage.setItem(KPI_TOUR_KEY, "1");
      return;
    }
    tourTimers.current.push(window.setTimeout(startKpiTour, 250));
  }
  function startKpiTour() {
    window.sessionStorage.setItem(KPI_TOUR_KEY, "1");
    const order = ["risk", "addr", "readiness"] as const;
    order.forEach((id, i) => {
      tourTimers.current.push(
        window.setTimeout(() => {
          setKpiFastFade(i > 0);
          setActiveMetric(id);
          setMetricFading(false);
          if (i > 0) {
            tourTimers.current.push(
              window.setTimeout(() => setKpiFastFade(false), 400)
            );
          }
        }, i * 3000)
      );
    });
    tourTimers.current.push(
      window.setTimeout(() => {
        setMetricFading(true);
        tourTimers.current.push(
          window.setTimeout(() => {
            setActiveMetric(null);
            setMetricFading(false);
          }, 700)
        );
      }, order.length * 3000)
    );
  }
  // Close the result modal; tourEligible = closed normally (not "check
  // another address"), the only path that may start the tour.
  function closeDetails(tourEligible: boolean) {
    setDetailsOpen(false);
    if (tourEligible) scheduleKpiTour();
  }
  // Cancel when the user changes tabs so a tour never runs in the background.
  const prevViewRef = useRef<View | null>(null);
  useEffect(() => {
    if (prevViewRef.current !== null && prevViewRef.current !== view) {
      cancelTour();
    }
    prevViewRef.current = view;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);
  const prevVerdict = useRef<Verdict | null>(null);
  useEffect(() => {
    const previous = prevVerdict.current;
    prevVerdict.current = verdict;
    if (!verdict || reduceMotion.current) {
      setScoreAnim(null);
      return;
    }
    if (previous === verdict) return;
    // Safe verdicts show the label, not a counting number.
    if (verdict === "safe_for_now") {
      setScoreAnim(null);
      return;
    }
    const target = RING_CFG[verdict].pct;
    if (target === null) {
      setScoreAnim(null);
      return;
    }
    const dur = 800;
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      setScoreAnim(Math.round(target * eased));
      if (t < 1) raf = requestAnimationFrame(step);
      else setScoreAnim(null);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [verdict]);

  // Landing gate: pass once per session, or immediately for deep links.
  useEffect(() => {
    const passed =
      window.sessionStorage.getItem("salvus-gate-passed") === "1" ||
      HASH_RE.test(window.location.hash);
    if (passed) {
      window.sessionStorage.setItem("salvus-gate-passed", "1");
    }
    setGatePassed(passed);
  }, []);

  function passGate(view?: View) {
    window.sessionStorage.setItem("salvus-gate-passed", "1");
    if (view) setView(view);
    setGatePassed(true);
  }
  // Help Center questions jump straight to the matching Docs section.
  // Help Center questions jump straight to the matching Docs section:
  // switch view, smooth-scroll (instant under reduced motion) and tint
  // the section card for 5 seconds before fading it back.
  function openDocsAt(anchor: string) {
    if (gatePassed) setView("docs");
    else setLandingSubView("docs");
    if (docHighlightTimer.current) clearTimeout(docHighlightTimer.current);
    setDocHighlight(anchor);
    docHighlightTimer.current = setTimeout(() => {
      setDocHighlight(null);
      docHighlightTimer.current = null;
    }, 5000);
    setTimeout(() => {
      document.getElementById(anchor)?.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "start",
      });
    }, 60);
  }
  // Highlight timers never outlive the component; leaving the Docs view
  // clears the highlight, entering it must not.
  useEffect(() => {
    if (view !== "docs") {
      if (docHighlightTimer.current) clearTimeout(docHighlightTimer.current);
      docHighlightTimer.current = null;
      setDocHighlight(null);
    }
  }, [view]);

  // Unmount-only cleanup: a view switch must not cancel the highlight.
  useEffect(() => {
    return () => {
      if (docHighlightTimer.current) clearTimeout(docHighlightTimer.current);
      docHighlightTimer.current = null;
    };
  }, []);


  // Addresses-checked counter, persisted (baseline 1,340).
  useEffect(() => {
    const stored = Number(window.localStorage.getItem("salvus-addresses-checked"));
    if (Number.isFinite(stored) && stored > 0) {
      setAddrCount(stored);
    } else {
      window.localStorage.setItem("salvus-addresses-checked", "1340");
    }
  }, []);

  // Sidebar collapse state, persisted.
  useEffect(() => {
    if (window.localStorage.getItem("salvus-sidebar-collapsed") === "1") {
      setCollapsed(true);
    }
  }, []);
  useEffect(() => {
    window.localStorage.setItem("salvus-sidebar-collapsed", collapsed ? "1" : "0");
  }, [collapsed]);

  async function runCheck(value: string) {
    cancelTour();
    const trimmed = value.trim();
    if (!trimmed) {
      setError("Please enter a wallet address.");
      return;
    }
        // Defensive guard: seed phrases / private keys never reach a lookup.
    if (looksLikeSecretPhrase(trimmed)) {
      setError(SECRET_WARNING);
      setAddress(""); // clear immediately; never send or log it
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await lookupAddress(trimmed);

      if (res.invalid) {

        // Format/checksum rejected before any chain call: show the distinct

        // invalid state rather than a generic input error.

        setResult(res);

        setVerdict("invalid");

        setCheckedAt(new Date());

        setModalOpen(false);

        setDetailsOpen(true);

      } else if (res.chain === "unknown") {

        setError(

          "Please enter a valid BTC, ETH, L2, or SOL address."

        );

      } else {
        setResult(res);
        setVerdict(
    res.invalid ? "invalid" : assessRisk(res.chain, res.address, res.hasSpent, res.isContract, res.p2pkFunded ?? null)
  );
        setCheckedAt(new Date());
        setAddrCount((c) => {
          const next = c + 1;
          window.localStorage.setItem("salvus-addresses-checked", String(next));
          return next;
        });
        window.history.replaceState(null, "", `#${res.chain}:${res.address}`);
        setModalOpen(false);
        setDetailsOpen(true);
      }
    } catch {
      setError("Lookup failed. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  function openQuickCheck() {
    cancelTour();
    setView("dashboard");
    setModalOpen(true);
    setTimeout(() => inputRef.current?.focus(), 50);
  }

  function copyAddress(a: string) {
    navigator.clipboard.writeText(a).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  // "Refresh Salvus": reset the per-address scanned result only.
  // Global reference stats (Addresses Checked, chart, Active checks) stay.
  // Exit: clear the session gate flag, reset state, return to the landing gate.
  function exitToGate() {
    cancelTour();
    cancelTour();
    window.sessionStorage.removeItem("salvus-gate-passed");
    resetSalvus();
    setGatePassed(false);
    setLandingSubView(null);
  }

  function resetSalvus() {
    cancelTour();
    setResult(null);
    setVerdict(null);
    setCheckedAt(null);
    setAddress("");
    setModalOpen(false);
    setDetailsOpen(false);
    // Clear the Ask Salvus chat and drop any in-flight request/typing.
    chatAbort.current?.abort();
    chatAbort.current = null;
    cancelTyping();
    msgCountRef.current = 0;
    setMessages([]);
    setQuestion("");
    setSending(false);
    window.history.replaceState(null, "", window.location.pathname);
    setSpinning(true);
    setTimeout(() => setSpinning(false), 400);
  }

  // Deep-link: auto-run a check from the URL hash on mount and on hashchange.
  const bootstrapped = useRef(false);
  useEffect(() => {
    function runFromHash() {
      const match = window.location.hash.match(HASH_RE);
      if (match) {
        setAddress(match[2]);
        runCheck(match[2]);
      }
    }
    if (!bootstrapped.current) {
      bootstrapped.current = true;
      runFromHash();
    }
    window.addEventListener("hashchange", runFromHash);
    return () => window.removeEventListener("hashchange", runFromHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setModalOpen(false);
        if (detailsOpenRef.current) closeDetailsRef.current(true);
        else setDetailsOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const detailsOpenRef = useRef(false);
  detailsOpenRef.current = detailsOpen;
  const closeDetailsRef = useRef(closeDetails);
  closeDetailsRef.current = closeDetails;

  // Focus trap for the result modal: focus first control on open,
  // cycle Tab inside, restore focus on close.
  const resultModalRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!detailsOpen) return;
    const prev = document.activeElement as HTMLElement | null;
    const node = resultModalRef.current;
    node?.querySelector<HTMLElement>("button")?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Tab" || !node) return;
      const f = [
        ...node.querySelectorAll<HTMLElement>(
          "button, [href], input, [tabindex]:not([tabindex='-1'])",
        ),
      ].filter((el) => el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0];
      const last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [detailsOpen]);

  const statusDot =
    verdict === "invalid"
      ? { cls: "bg-[#94A3B8]", text: "Invalid address" }
      : verdict === "exposed"
      ? { cls: "bg-danger", text: "At risk" }
      : verdict === "safe_for_now"
        ? { cls: "bg-safe", text: "Safe for now" }
        : verdict === "no_private_key"
          ? { cls: "bg-faint", text: "No private key" }
          : verdict === "unknown"
            ? { cls: "bg-warn", text: "Couldn't verify" }
            : { cls: "bg-faint", text: "No address checked yet" };
  const statusPill =
    verdict === "invalid"
      ? { label: "Invalid", cls: "bg-pill text-[#475569] dark:text-[rgba(255,255,255,0.64)]" }
      : verdict === "exposed"
      ? { label: "At Risk", cls: "bg-danger/15 text-danger" }
      : verdict === "safe_for_now"
        ? { label: "Safe for now", cls: "bg-safe/15 text-safe" }
        : verdict === "unknown"
          ? { label: "Couldn't verify", cls: "bg-warn/15 text-warn" }
          : verdict === "no_private_key"
            ? { label: "No private key", cls: "bg-pill text-faint" }
            : null;

  const helpPane = (
            <div className="mx-auto max-w-2xl">
              <Eyebrow>Support</Eyebrow>
              <h2 className="mt-2 text-xl tracking-tight">
                Contact Salvus Founder
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-faint">
                Salvus is built and maintained independently. If you need help,
                found a bug, or want to report a false verdict, reach out
                directly on X.
              </p>
              <a
                href="https://x.com/4thsonxbt"
                target="_blank"
                rel="noopener noreferrer"
                className="focus-ring mt-5 inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2.5 text-sm text-white shadow-sm transition hover:bg-royal"
              >
                Message on X →
              </a>
              <p className="mt-4 text-xs leading-relaxed text-faint">
                For security issues or false verdict reports, include the wallet
                address and chain in your DM.
              </p>
              <div className="mt-8">
                <p className="text-[11px] uppercase tracking-[0.14em] text-faint">
                  Common questions
                </p>
                <div className="mt-3 space-y-2">
                  {HELP_QA.map((q) => (
                    <button
                      key={q.anchor}
                      type="button"
                      onClick={() => openDocsAt(q.anchor)}
                      className="focus-ring flex w-full items-center justify-between gap-3 rounded-xl border border-edge bg-card px-3 py-2.5 text-left transition hover:bg-pill"
                    >
                      <span className="text-xs text-fg">{q.q}</span>
                      <span className="shrink-0 text-[11px] text-royal">
                        Open in Docs →
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
  );
  const docsPane = (
            <div className="mx-auto max-w-[760px]">
              <Eyebrow>Documentation</Eyebrow>
              <h2 className="mt-2 text-xl tracking-tight">
                How Salvus works
              </h2>
              <p className="mt-1 text-sm text-faint">
                A guide to quantum exposure, public keys, and how to read your
                verdict.
              </p>

              <div className="mt-6 space-y-4">
                {/* Network Reference sources */}
                <Card className="reveal p-5">
                  <p className="text-sm text-fg">Network Reference sources</p>
                  <p className="mt-2 text-xs leading-relaxed text-faint">
                    The 27.1% headline on the Network Reference card is a
                    reference figure for global Bitcoin public-key exposure,
                    not a live metric. Reference source:{" "}
                    <a
                      href="https://bitcoinops.org/en/topics/quantum-resistance/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#2563EB] dark:text-[#7CA1F3] underline decoration-[#2563EB]/40 underline-offset-2"
                    >
                      Bitcoin Optech — Quantum resistance ↗
                    </a>
                    .
                  </p>
                </Card>

                {/* 1 — Why public key exposure matters */}
                <Card
                  id="doc-exposure"
                  className={`reveal reveal-in-view p-5 doc-section ${docHighlight === "doc-exposure" ? "doc-highlight" : ""}`}
>                  <p className="text-sm text-fg">
                    1 · Why public key exposure matters
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-faint">
                    Bitcoin and Ethereum sign with elliptic-curve signatures
                    (secp256k1) and Solana uses Ed25519. A sufficiently powerful
                    quantum computer running Shor&apos;s algorithm could derive a
                    private key from a public key. Before that key is ever
                    revealed on-chain, only its hash is visible, so a quantum
                    attacker has nothing to target. Once the public key appears
                    on-chain, the address is permanently exposed to future
                    quantum key recovery. Taproot (bc1p…) public keys are visible from
creation, and every Solana address is a public key by design.
</p>
                  <svg
                    viewBox="0 0 640 72"
                    className="mt-4 w-full"
                    aria-hidden="true"
                  >
                    <rect
                      x="0"
                      y="14"
                      width="170"
                      height="44"
                      rx="10"
                      fill="rgb(var(--pill))"
                      stroke="var(--svg-border)"
                    />
                    <text
                      x="85"
                      y="41"
                      textAnchor="middle"
                      fontSize="12"
                      fill="rgb(var(--fg))"
                    >
                      Address (hashed)
                    </text>
                    <path
                      d="M178 36h44m-8-6l8 6-8 6"
                      stroke="var(--svg-muted)"
                      strokeWidth="2"
                      fill="none"
                      strokeLinecap="round"
                    />
                    <rect
                      x="230"
                      y="14"
                      width="230"
                      height="44"
                      rx="10"
                      fill="rgb(var(--pill))"
                      stroke="var(--svg-border)"
                    />
                    <text
                x="345"
                y="31"
                textAnchor="middle"
                fontSize="11"
                fill="rgb(var(--fg))"
              >
                Public key (revealed when spent,
              </text>
              <text
                x="345"
                y="46"
                textAnchor="middle"
                fontSize="11"
                fill="rgb(var(--fg))"
              >
                or at creation for Taproot)
              </text>
                    <path
                      d="M468 36h44m-8-6l8 6-8 6"
                      stroke="var(--svg-muted)"
                      strokeWidth="2"
                      fill="none"
                      strokeLinecap="round"
                    />
                    <rect
                      x="520"
                      y="14"
                      width="120"
                      height="44"
                      rx="10"
                      fill="#DC26261a"
                      stroke="#DC2626"
                      strokeOpacity="0.4"
                    />
                    <text
                      x="580"
                      y="41"
                      textAnchor="middle"
                      fontSize="12"
                      fill="#DC2626"
                    >
                      Quantum risk
                    </text>
                  </svg>
                </Card>

                {/* 2 — How Salvus checks an address */}
                <Card
                  id="doc-how-it-checks"
                  className={`reveal reveal-in-view p-5 doc-section ${docHighlight === "doc-how-it-checks" ? "doc-highlight" : ""}`}
>                  <p className="text-sm text-fg">
                    2 · How Salvus checks an address
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-faint">
                    Salvus never asks for a wallet connection or a private key.
              It detects the chain from the address format, queries
              public chain APIs for Bitcoin (Blockstream), and for
              Ethereum, Base, Arbitrum, Optimism, and Polygon (public
              EVM RPCs, with backup endpoints), then uses format
              validation for Solana, and applies a deterministic
              exposure model.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                    {["Detect chain", "Check on-chain exposure", "Return verdict"].map(
                      (step, i) => (
                        <span key={step} className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-edge bg-pill px-3 py-1.5">
                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-royal text-[10px] text-white">
                              {i + 1}
                            </span>
                            {step}
                          </span>
                          {i < 2 && (
                            <span className="text-faint" aria-hidden="true">
                              →
                            </span>
                          )}
                        </span>
                      ),
                    )}
                  </div>
                </Card>

                {/* 3 — Verdict meanings */}
                <Card
                  id="doc-verdicts"
                  className={`reveal reveal-in-view p-5 doc-section ${docHighlight === "doc-verdicts" ? "doc-highlight" : ""}`}
>                  <p className="text-sm text-fg">
                    3 · Verdict meanings
                  </p>
                  <div className="mt-3 divide-y divide-edge">
                    {VERDICT_DOCS.map((v) => (
                      <div key={v.name} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                        <span
                          className="mt-1 h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: v.dot }}
                          aria-hidden="true"
                        />
                        <div>
                          <p className="text-xs text-fg">{v.name}</p>
                          <p className="mt-0.5 text-xs leading-relaxed text-faint">
                            {v.body}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>

                {/* 4 — Supported chains */}
                <Card
                  id="doc-chains"
                  className={`reveal reveal-in-view p-5 doc-section ${docHighlight === "doc-chains" ? "doc-highlight" : ""}`}
>                  <p className="text-sm text-fg">
                    4 · Supported chains
                  </p>
                  <div className="mt-3 divide-y divide-edge">
                    {CHAIN_DOCS.map((c) => (
                      <div key={c.chain} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                        <span className="mt-0.5 shrink-0">
                          <CoinMark chain={c.chain} size={16} />
                        </span>
                        <div>
                          <p className="text-xs text-fg">{c.name}</p>
                          <p className="mt-0.5 text-xs leading-relaxed text-faint">
                            {c.note}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>

                {/* 5 — Limitations & disclaimer */}
                <Card
                  id="doc-limitations"
                  className={`reveal reveal-in-view p-5 doc-section ${docHighlight === "doc-limitations" ? "doc-highlight" : ""}`}
>                  <p className="text-sm text-fg">
                    5 · Limitations &amp; disclaimer
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-faint">
                    No cryptographically relevant quantum computer (CRQC) exists
                    today. Salvus measures forward-looking public-key exposure,
                    not immediate theft risk. It is an educational security tool
                    and not financial or security advice.
                  </p>
                </Card>

                {/* 6 — Data & privacy */}
                <Card
                  id="doc-privacy"
                  className={`reveal reveal-in-view p-5 doc-section ${docHighlight === "doc-privacy" ? "doc-highlight" : ""}`}
>                  <p className="text-sm text-fg">
                    6 · Data &amp; privacy
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-faint">
                    No wallet connection. No private keys. No personal data
                    stored. Chain lookups query public chain APIs directly, and
                    Salvus&apos;s own API routes (news, Ask Salvus) are stateless and
                    keep nothing about your address. The browser only stores
                    lightweight UI preferences (theme, local counter) in
                    localStorage. Salvus only ever needs a public wallet address. Never enter a seed phrase or private key anywhere on this site.
</p>
                </Card>

                {/* 7 — Readiness Index */}
      <Card className="reveal p-5">
        <p className="text-sm text-fg">7 · Readiness Index</p>
        <p className="mt-2 text-xs leading-relaxed text-faint">
          The Readiness Index in the sidebar is a curated scoreboard of public
          post-quantum migration status across major chains, with per-chain
          scheme, exposure notes, timelines, and source links. Scores are
          reference values compiled from public announcements — not live chain
          data, not project endorsements, and not financial advice.
        </p>
      </Card>

      {/* 8 — About Salvus */}
                <Card
                  id="doc-about"
                  className={`reveal reveal-in-view p-5 doc-section ${docHighlight === "doc-about" ? "doc-highlight" : ""}`}
>                  <p className="text-sm text-fg">8 · About Salvus</p>
                  <p className="mt-2 text-xs leading-relaxed text-faint">
                    Salvus (Latin for safe) was built to make quantum exposure
                    understandable for every wallet holder before the
                    post-quantum migration window arrives.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-edge pt-4">
                    <a
                      href="https://x.com/4thsonxbt"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="focus-ring inline-flex items-center gap-1.5 rounded-full bg-ink px-3.5 py-2 text-xs text-white transition hover:bg-royal"
                    >
                      Follow on X →
                    </a>
                  </div>
                </Card>
              </div>
            </div>
  );

  // First paint: render nothing to avoid a gate/dashboard flash.
  if (gatePassed === null) return null;

  if (!gatePassed && landingSubView) {
    return (
      <div className="min-h-screen bg-white dark:bg-black text-[#0F172A] dark:text-white">
        <div className="mx-auto w-full max-w-[1080px] px-4 py-6 sm:px-6 sm:py-8">
          <header className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setLandingSubView(null);
                window.scrollTo({ top: 0 });
              }}
              className="focus-ring inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-[#334155] dark:text-[rgba(255,255,255,0.86)] transition-colors hover:bg-[#F1F5F9] dark:hover:bg-[rgba(255,255,255,0.08)]"
            >
              <Icon d={icons.arrowLeft} className="h-4 w-4 shrink-0" />
              Back
            </button>
            <ThemeToggle />
          </header>
          <main className="mt-6 pb-10">
            {landingSubView === "help" ? helpPane : docsPane}
          </main>
        </div>
      </div>
    );
  }

  if (!gatePassed) {
    return (
      <div className="min-h-screen bg-white dark:bg-black text-[#0F172A] dark:text-white">
        <div className="mx-auto w-full max-w-[1080px] px-4 py-6 sm:px-6 sm:py-8">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-lg font-bold uppercase tracking-wide">
              Salvus
            </span>
<ThemeToggle />
          </header>

          <section className="mx-auto mt-10 max-w-[720px] text-center sm:mt-14">
            <p className="text-xs font-semibold uppercase tracking-[0.06em] text-[#1E40AF] dark:text-[#7CA1F3]">
              Quantum Exposure Checker
            </p>
            <h1 className="mt-3 text-4xl font-medium tracking-[-0.04em] text-[#090E1A] dark:text-white sm:text-5xl md:text-[56px] md:leading-[1.08]">
              Know your <span className="text-[#2563EB] dark:text-[#7CA1F3]">quantum</span>{" "}
              exposure.
            </h1>
            <button
              type="button"
              onClick={() => passGate("dashboard")}
              className="focus-ring mt-5 rounded-full bg-[#2563EB] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#1D4ED8]"
            >
              Launch Tool →
            </button>
            <p className="mt-3 text-xs text-[#64748B] dark:text-[rgba(255,255,255,0.64)]">
              Public address only. No wallet connection. Never asks for a seed
              phrase.
            </p>
          </section>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            <LandingCard
              title="Chain Support"
              desc="Check BTC, ETH, L2s, and SOL for quantum exposure."
            >
              <div className="marquee-fade w-full space-y-2">
                <MarqueeRow
                  chains={["btc", "eth", "base", "arbitrum", "optimism"]}
                />
                <MarqueeRow
                  reverse
                  chains={["polygon", "sol", "btc", "eth", "base"]}
                />
                <MarqueeRow
                  chains={[
                    "arbitrum",
                    "optimism",
                    "polygon",
                    "sol",
                    "eth",
                    "btc",
                  ]}
                />
              </div>
            </LandingCard>

            <LandingCard
              title="Nothing to install"
              desc="Salvus runs in the browser. No download required."
            >
              <div className="w-full max-w-[320px] overflow-hidden rounded-xl border border-[#E5EAF2] dark:border-[rgba(255,255,255,0.14)] bg-white dark:bg-[#0B0B0B] shadow-sm">
                <div className="flex items-center gap-1.5 border-b border-[#E5EAF2] dark:border-[rgba(255,255,255,0.14)] px-3 py-2">
                  <span className="h-2 w-2 rounded-full bg-[#EF4444]" />
                  <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
                  <span className="h-2 w-2 rounded-full bg-[#22C55E]" />
                  <span className="ml-2 text-[10px] font-medium text-[#64748B] dark:text-[rgba(255,255,255,0.64)]">
                    salvus
                  </span>
                </div>
                <div className="px-3 py-3">
                  <div className="rounded-lg bg-[#F1F5F9] dark:bg-[#111214] px-3 py-2 text-[11px] text-[#475569] dark:text-[rgba(255,255,255,0.64)]">
                    Paste a wallet address. No install.
                  </div>
                </div>
              </div>
            </LandingCard>

            <LandingCard
              title="Safe by Design"
              desc="No wallet connection. Never asks for a seed phrase or private key."
            >
              <div className="relative w-full max-w-[320px]">
                <div className="rounded-2xl border-2 border-dashed border-[#E5EAF2] dark:border-[rgba(255,255,255,0.14)] px-4 pb-4 pt-6">
                  <div className="grid grid-cols-4 gap-2">
                    {["target", "key", "shield", "eye"].map((k) => (
                      <span
                        key={k}
                        className="flex h-10 items-center justify-center rounded-lg border border-[#E5EAF2] dark:border-[rgba(255,255,255,0.14)] bg-white dark:bg-[#0B0B0B] text-[#2563EB] dark:text-[#7CA1F3]"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          className="h-4 w-4"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          aria-hidden="true"
                        >
                          {k === "target" && (
                            <>
                              <circle cx="12" cy="12" r="8" />
                              <circle cx="12" cy="12" r="3" />
                            </>
                          )}
                          {k === "key" && (
                            <>
                              <circle cx="8" cy="12" r="3" />
                              <path d="M11 12h10M17 12v3M20 12v2" />
                            </>
                          )}
                          {k === "shield" && (
                            <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" />
                          )}
                          {k === "eye" && (
                            <>
                              <path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z" />
                              <circle cx="12" cy="12" r="2.5" />
                            </>
                          )}
                        </svg>
                      </span>
                    ))}
                  </div>
                </div>
                <span className="absolute -top-3.5 left-1/2 flex h-7 w-7 -translate-x-1/2 items-center justify-center rounded-full border border-[#E5EAF2] dark:border-[rgba(255,255,255,0.14)] bg-white dark:bg-[#0B0B0B] text-[#0F172A] dark:text-white shadow-sm">
                  <svg
                    viewBox="0 0 24 24"
                    className="h-3.5 w-3.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <rect x="5" y="10" width="14" height="10" rx="2" />
                    <path d="M8 10V7a4 4 0 018 0v3" />
                  </svg>
                </span>
              </div>
            </LandingCard>

            <LandingCard
              title="Super Fast"
              desc="Scan a wallet in seconds and see the verdict right away."
            >
              <div className="w-full max-w-[320px] space-y-2.5 py-2">
                {["0s", "0.4s", "0.8s"].map((delay, i) => (
                  <div
                    key={i}
                    className="speed-line flex items-center gap-1.5"
                    style={{ animationDelay: delay }}
                  >
                    <span className="h-0.5 flex-1 rounded-full bg-gradient-to-r from-[#1D4ED8] to-[#3B82F6]" />
                    <span className="h-1.5 w-1.5 rounded-full bg-[#3B82F6] shadow-[0_0_6px_rgba(59,130,246,0.8)]" />
                  </div>
                ))}
              </div>
            </LandingCard>

            <LandingCard
              title="Ask Salvus"
              eyebrow="Quantum AI"
              desc="Ask Salvus explains a verdict in plain language."
            >
              <div className="w-full max-w-[320px] space-y-2">
                <div className="ml-auto w-fit max-w-[80%] rounded-xl rounded-br-sm bg-[#EFF6FF] dark:bg-[rgba(37,99,235,0.16)] px-3 py-2 text-[11px] text-[#1D4ED8] dark:text-[#7CA1F3]">
                  What is quantum security?
                </div>
                <div className="w-fit max-w-[85%] rounded-xl rounded-bl-sm border border-[#E5EAF2] dark:border-[rgba(255,255,255,0.14)] bg-white dark:bg-[#0B0B0B] px-3 py-2 text-[11px] text-[#334155] dark:text-[rgba(255,255,255,0.86)] shadow-sm">
                  It protects crypto from future quantum computers that
                  could derive private keys from exposed public keys.
                </div>
              </div>
            </LandingCard>

<LandingCard
 title="Dark mode"
 desc="Want to check at night? We got you covered."
>
 <DarkModeMockup />
</LandingCard>
          </div>

          <footer className="py-8 text-center">
            <p className="text-xs text-[#64748B] dark:text-[rgba(255,255,255,0.64)]">
              © 2027 Salvus. All rights reserved.
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-[#64748B] dark:text-[rgba(255,255,255,0.64)]">
              <button
                type="button"
                onClick={() => {
                setLandingSubView("docs");
                window.scrollTo({ top: 0 });
              }}
                className="focus-ring hover:text-[#334155] dark:text-[rgba(255,255,255,0.86)]"
              >
                Docs
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => {
                setLandingSubView("help");
                window.scrollTo({ top: 0 });
              }}
                className="focus-ring hover:text-[#334155] dark:text-[rgba(255,255,255,0.86)]"
              >
                Help
              </button>
              <span aria-hidden="true">·</span>
              <a
                href="https://x.com/4thsonxbt"
                target="_blank"
                rel="noopener noreferrer"
                className="focus-ring hover:text-[#334155] dark:text-[rgba(255,255,255,0.86)]"
              >
                Support on X
              </a>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setGateTermsOpen(true)}
                className="focus-ring hover:text-[#334155] dark:text-[rgba(255,255,255,0.86)]"
              >
                Terms &amp; privacy
              </button>
            </div>
          </footer>

          {gateTermsOpen && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
              onClick={() => setGateTermsOpen(false)}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Terms and privacy"
                className="w-full max-w-md rounded-2xl border border-edge bg-card p-5 text-left shadow-xl"
                onClick={(e) => e.stopPropagation()}
              >
                <p className="text-sm font-medium">Terms &amp; Privacy</p>
                <p className="mt-3 text-sm leading-relaxed text-faint">
                  Salvus requires no account and no wallet connection. No
                  private keys or personal data are collected. Checks query
                  public chain APIs using only the address you enter. Not
                  financial or security advice.
                </p>
                <button
                  type="button"
                  onClick={() => setGateTermsOpen(false)}
                  className="focus-ring mt-5 w-full rounded-xl border border-edge bg-pill px-3 py-2 text-xs transition hover:bg-active"
                >
                  Close
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen text-fg">
      {/* ---------- Sidebar ---------- */}
      <aside
        className={`fixed inset-y-0 left-0 z-20 hidden flex-col border-r border-edge bg-panel py-5 shadow-[4px_0_24px_rgba(15,23,42,0.05)] transition-[width] duration-200 ease-in-out overflow-hidden lg:flex ${
          collapsed ? "w-16 items-center px-2" : "w-60 px-4"
        }`}
      >
        <div
          className={`mb-5 flex items-center ${collapsed ? "flex-col gap-3" : "justify-between px-2"}`}
        >
          {!collapsed && (
            <span className="text-[20px] uppercase tracking-[-0.02em] text-fg">
              Salvus
            </span>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="focus-ring rounded-lg p-1.5 text-[#64748B] dark:text-[rgba(255,255,255,0.64)] transition-colors hover:bg-[#F1F5F9] dark:hover:bg-[rgba(255,255,255,0.08)] hover:text-fg"
          >
            <Icon
              d={collapsed ? icons.chevronsRight : icons.chevronsLeft}
              className="h-5 w-5"
              strokeWidth={1.8}
            />
          </button>
        </div>

        <p className="mb-2 px-2 text-[10px] uppercase tracking-[0.12em] text-faint">
          <SideLabel collapsed={collapsed}>Platform</SideLabel>
        </p>
        <nav className="flex w-full flex-col gap-1.5">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              title={item.label}
              aria-label={item.label}
              className={`focus-ring relative flex items-center rounded-xl text-[15px] tracking-tight transition-colors ${
                collapsed ? "justify-center px-0 py-3" : "gap-3 px-3 py-3"
              } ${
                view === item.id
                  ? "border border-[#E2E8F0] dark:border-[rgba(255,255,255,0.10)] bg-white dark:bg-[#0B0B0B] text-fg shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
                  : "text-[#334155] dark:text-[rgba(255,255,255,0.86)] hover:bg-[#F1F5F9] dark:hover:bg-[rgba(255,255,255,0.08)]"
              }`}
            >
              {view === item.id && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 h-[18px] w-[3px] -translate-y-1/2 rounded-full bg-royal"
                />
              )}
              <Icon
                d={item.icon}
                className={`h-[18px] w-[18px] shrink-0 ${
                  view === item.id ? "text-royal" : "text-[#475569] dark:text-[rgba(255,255,255,0.64)]"
                }`}
              />
              <SideLabel collapsed={collapsed}>{item.label}</SideLabel>
            </button>
          ))}
          <button
            type="button"
            onClick={resetSalvus}
            title="Refresh Salvus"
            aria-label="Refresh Salvus"
            className={`focus-ring flex items-center rounded-xl text-[15px] tracking-tight text-[#334155] dark:text-[rgba(255,255,255,0.86)] transition-colors hover:bg-[#F1F5F9] dark:hover:bg-[rgba(255,255,255,0.08)] hover:text-fg ${
              collapsed ? "justify-center px-0 py-3" : "gap-3 px-3 py-3"
            }`}
          >
            <Icon
              d={icons.refresh}
              className={`h-[18px] w-[18px] shrink-0 text-[#475569] dark:text-[rgba(255,255,255,0.64)] ${spinning ? "animate-spin" : ""}`}
            />
            <SideLabel collapsed={collapsed}>Refresh Salvus</SideLabel>
          </button>
        </nav>

        <div className="mt-auto flex w-full flex-col items-center">
          <div className="mb-1 flex w-full flex-col gap-1 border-t border-[#E5EAF2] dark:border-[rgba(255,255,255,0.14)] pt-3">
            {(["Help Center", "Documentation"] as const).map((label, i) => (
              <button
                key={label}
                type="button"
                title={label}
                aria-label={label}
                onClick={() => setView(i === 0 ? "help" : "docs")}
                className={`focus-ring flex items-center rounded-lg py-1.5 text-left text-[13px] hover:bg-active/50 hover:text-fg ${
                  (i === 0 && view === "help") || (i === 1 && view === "docs")
                    ? "text-fg"
                    : "text-[#475569] dark:text-[rgba(255,255,255,0.64)]"
                } ${collapsed ? "justify-center px-0" : "gap-2.5 px-2.5"}`}
              >
                <Icon d={i === 0 ? icons.help : icons.docs} className="h-[18px] w-[18px] shrink-0" />
                <SideLabel collapsed={collapsed}>{label}</SideLabel>
              </button>
            ))}
            <SidebarThemeRow collapsed={collapsed} />
<button
              type="button"
              onClick={exitToGate}
              title="Exit to landing"
              aria-label="Exit to landing"
              className={`focus-ring flex items-center rounded-lg py-1.5 text-left text-[13px] text-[#475569] dark:text-[rgba(255,255,255,0.64)] transition-colors hover:bg-active/50 hover:text-fg ${
                collapsed ? "justify-center px-0" : "gap-2.5 px-2.5"
              }`}
            >
              <Icon d={icons.arrowLeft} className="h-[18px] w-[18px] shrink-0" />
              <SideLabel collapsed={collapsed}>Exit</SideLabel>
            </button>
          </div>

          <a
            href="https://x.com/4thsonxbt"
            target="_blank"
            rel="noopener noreferrer"
            className={`focus-ring mt-3 flex w-full items-center rounded-lg border-t border-[#E5EAF2] dark:border-[rgba(255,255,255,0.14)] py-1.5 pt-3 text-[13px] text-[#475569] dark:text-[rgba(255,255,255,0.64)] transition-colors hover:bg-active/50 hover:text-fg ${
              collapsed ? "justify-center px-0" : "gap-2.5 px-2.5"
            }`}
          >
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              className="h-4 w-4 shrink-0"
              aria-hidden="true"
            >
              <path d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3l-4.9-6.4L6.4 22H3.3l7.3-8.3L1.6 2h6.4l4.4 5.9L18.9 2zm-1.1 18h1.7L7.1 3.9H5.3L17.8 20z" />
            </svg>
            <SideLabel collapsed={collapsed}>Support on X</SideLabel>
          </a>
        </div>
      </aside>

      {/* ---------- Mobile drawer (slide-in, all nav items) ---------- */}
      {mobileDrawerOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col overflow-y-auto border-r border-edge bg-panel px-4 py-5 shadow-[4px_0_24px_rgba(15,23,42,0.12)] lg:hidden">
            <div className="mb-5 flex items-center justify-between px-2">
              <span className="text-[20px] uppercase tracking-[-0.02em] text-fg">
                Salvus
              </span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Close menu"
                className="focus-ring rounded-lg p-1.5 text-[#64748B] dark:text-[rgba(255,255,255,0.64)] transition-colors hover:bg-[#F1F5F9] dark:hover:bg-[rgba(255,255,255,0.08)] hover:text-fg"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <p className="mb-2 px-2 text-[10px] uppercase tracking-[0.12em] text-faint">
              Platform
            </p>
            <nav className="flex w-full flex-col gap-1.5">
              {NAV.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setView(item.id);
                    setMobileDrawerOpen(false);
                  }}
                  className={`focus-ring flex items-center gap-3 rounded-xl px-3 py-3 text-[15px] tracking-tight transition-colors ${
                    view === item.id
                      ? "border border-[#E2E8F0] dark:border-[rgba(255,255,255,0.10)] bg-white dark:bg-[#0B0B0B] text-fg shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
                      : "text-[#334155] dark:text-[rgba(255,255,255,0.86)] hover:bg-[#F1F5F9] dark:hover:bg-[rgba(255,255,255,0.08)]"
                  }`}
                >
                  <Icon
                    d={item.icon}
                    className={`h-[18px] w-[18px] shrink-0 ${
                      view === item.id ? "text-royal" : "text-[#475569] dark:text-[rgba(255,255,255,0.64)]"
                    }`}
                  />
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  resetSalvus();
                  setMobileDrawerOpen(false);
                }}
                className="focus-ring flex items-center gap-3 rounded-xl px-3 py-3 text-[15px] tracking-tight text-[#334155] dark:text-[rgba(255,255,255,0.86)] transition-colors hover:bg-[#F1F5F9] dark:hover:bg-[rgba(255,255,255,0.08)] hover:text-fg"
              >
                <Icon
                  d={icons.refresh}
                  className={`h-[18px] w-[18px] shrink-0 text-[#475569] dark:text-[rgba(255,255,255,0.64)] ${spinning ? "animate-spin" : ""}`}
                />
                Refresh Salvus
              </button>
            </nav>

            <div className="mt-auto flex w-full flex-col">
              <div className="mb-1 flex w-full flex-col gap-1 border-t border-[#E5EAF2] dark:border-[rgba(255,255,255,0.14)] pt-3">
                {(["Help Center", "Documentation"] as const).map((label, i) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      setView(i === 0 ? "help" : "docs");
                      setMobileDrawerOpen(false);
                    }}
                    className={`focus-ring flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] hover:bg-active/50 hover:text-fg ${
                      (i === 0 && view === "help") || (i === 1 && view === "docs")
                        ? "text-fg"
                        : "text-[#475569] dark:text-[rgba(255,255,255,0.64)]"
                    }`}
                  >
                    <Icon d={i === 0 ? icons.help : icons.docs} className="h-[18px] w-[18px] shrink-0" />
                    {label}
                  </button>
                ))}
                <SidebarThemeRow />
<button
                  type="button"
                  onClick={() => {
                    exitToGate();
                    setMobileDrawerOpen(false);
                  }}
                  className="focus-ring flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-[#475569] dark:text-[rgba(255,255,255,0.64)] transition-colors hover:bg-active/50 hover:text-fg"
                >
                  <Icon d={icons.arrowLeft} className="h-[18px] w-[18px] shrink-0" />
                  Exit
                </button>
              </div>

              <a
                href="https://x.com/4thsonxbt"
                target="_blank"
                rel="noopener noreferrer"
                className="focus-ring mt-3 flex w-full items-center gap-2.5 rounded-lg border-t border-[#E5EAF2] dark:border-[rgba(255,255,255,0.14)] py-1.5 pt-3 px-2.5 text-[13px] text-[#475569] dark:text-[rgba(255,255,255,0.64)] transition-colors hover:bg-active/50 hover:text-fg"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-4 w-4 shrink-0"
                  aria-hidden="true"
                >
                  <path d="M18.9 2H22l-6.8 7.8L23.2 22h-6.3l-4.9-6.4L6.4 22H3.3l7.3-8.3L1.6 2h6.4l4.4 5.9L18.9 2zm-1.1 18h1.7L7.1 3.9H5.3L17.8 20z" />
                </svg>
                Support on X
              </a>
            </div>
          </aside>
        </>
      )}

      {/* ---------- Main column ---------- */}
      <div
        className={`flex min-w-0 flex-1 flex-col transition-[margin] duration-200 ease-in-out ${
          collapsed ? "lg:ml-16" : "lg:ml-60"
        }`}
      >
        {/* Floating curved sheet: rounded top-left corner over the mist background. */}
        <div className="sheet-curve flex min-h-0 flex-1 flex-col bg-card">
        {/* Mobile header */}
        <header className="flex items-center justify-between border-b border-edge px-4 py-3 lg:hidden">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open menu"
              className="focus-ring -ml-1 rounded-lg p-1.5 text-fg transition-colors hover:bg-active"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 12h18M3 6h18M3 18h18" strokeLinecap="round" />
              </svg>
            </button>
            <span className="text-sm font-semibold">Salvus</span>
          </div>
        </header>
        <div className="flex items-center justify-between border-b border-edge px-4 py-2 lg:hidden">
          <span className="rounded-full bg-active px-3 py-1.5 text-xs text-royal">
            {VIEW_LABELS[view]}
          </span>
          <div className="flex items-center gap-1.5 rounded-full border border-edge bg-pill px-2.5 py-1 text-[11px] text-faint">
            <span className="live-orb h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            <span>Live on-chain data</span>
          </div>
        </div>

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {view === "dashboard" && (
            <div className="mx-auto max-w-6xl">
              {/* Top bar */}
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
  <Eyebrow>Salvus · Quantum Exposure</Eyebrow>
  <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#64748B] dark:text-[rgba(255,255,255,0.64)]">
    Vol. 01
  </span>
</div>
                  <h1 className="mt-2 text-[42px] leading-[1.05] tracking-[-0.05em] text-[#090E1A] dark:text-white sm:text-6xl lg:text-7xl xl:text-[96px]">
  Know your <span className="text-[#2563EB] dark:text-[#7CA1F3]">quantum</span> exposure.
</h1>
                  <p className="mt-2 text-[15px] text-faint">
                    Quantum exposure overview
                  </p>
              <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#64748B] dark:text-[rgba(255,255,255,0.64)] md:hidden">
                BTC · ETH · L2s · SOL
              </p>
                </div>
                <div className="hidden items-center gap-3 md:flex">
                  <PillButton>BTC · ETH · L2s · SOL</PillButton>
                  <PillButton>
                    <span className="live-orb" aria-hidden="true" />
                    Live on-chain data
                  </PillButton>
                  <button
                    type="button"
                    onClick={openQuickCheck}
                    className="focus-ring rounded-full bg-ink px-4 py-2.5 text-sm text-white shadow-sm transition hover:bg-royal"
                  >
                    + Quick Check
                  </button>
                </div>
              </div>

              {/* Mobile primary action: thumb-friendly full-width Quick Check */}
        <button
          type="button"
          onClick={openQuickCheck}
          className="focus-ring w-full rounded-xl bg-[#090E1A] py-3 text-sm text-white shadow-sm transition hover:bg-royal lg:hidden"
        >
          Quick Check a wallet address →
        </button>

        {/* Live ticker strip */}
              <div
                className="ticker-wrap mt-6 mb-6 overflow-hidden py-2 bg-[linear-gradient(90deg,#1D4ED8_0%,#2563EB_45%,#3B82F6_75%,#60A5FA_100%)]"
          style={{
            boxShadow: "0 8px 24px rgba(37, 99, 235, 0.25)",
            maskImage:
              "linear-gradient(to right, transparent 0%, black 3%, black 97%, transparent 100%)",
            WebkitMaskImage:
              "linear-gradient(to right, transparent 0%, black 3%, black 97%, transparent 100%)",
          }}
                aria-hidden="true"
              >
                <div className="ticker-track text-xs text-white/95">
                  {[0, 1].map((copy) => (
                    <span key={copy} className="inline-flex items-center">
                      {TICKER_ITEMS.map((item) => (
                        <span key={item} className="inline-flex items-center">
                          <span className="px-4">{item}</span>
                          <span className="ticker-dot" aria-hidden="true" />
                        </span>
                      ))}
                    </span>
                  ))}
                </div>
              </div>

              {/* Row 1: metrics in one card, divided */}
              <Card className="grid grid-cols-1 divide-y divide-edge sm:grid-cols-3 sm:divide-x sm:divide-y-0">
  {[
    {
      id: "risk",
      label: "Risk exposure",
      value:
        scoreAnim !== null
          ? `${scoreAnim}%`
          : riskDisplay(verdict),
      badge: icons.shield,
      explain:
        "Shows how exposed the latest checked address is to future quantum attacks. High red = public key already on-chain (At Risk). Low green = not yet exposed (Safe for now). — = no address checked yet.",
      custom: (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] transition-colors duration-300 ${
            activeMetric === "risk" && !metricFading
              ? "bg-white dark:bg-[#0B0B0B]/20 text-white"
              : "border border-edge bg-pill text-[#475569] dark:text-[rgba(255,255,255,0.64)]"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${statusDot.cls}`}
            aria-hidden="true"
          />
          {statusDot.text}
        </span>
      ),
      delta: true,
      deltaText: "",
    },
    {
      id: "addr",
      label: "Addresses Checked",
      value: refNums ? refNums.addr : addrCount.toLocaleString(),
      badge: icons.search,
      explain:
        "Addresses scanned in this browser. Increments each time you run a Quick Check.",
      custom: null,
      delta: false,
      deltaText: "",
    },
    {
      id: "readiness",
      label: "Quantum Readiness",
      value: refNums ? refNums.read : `${getAverageReadiness()}%`,
      badge: icons.bars,
      explain:
        "Reference average readiness across ecosystems in the Salvus Readiness Index (based on public PQC roadmaps).",
      custom: null,
      delta: false,
      deltaText: "",
    },
  ].map((m) => {
    const on = activeMetric === m.id && !metricFading;
    const lit = activeMetric === m.id;
    const fadeDur = on || kpiFastFade ? "250ms" : "700ms";
    return (
      <button
        key={m.id}
        type="button"
        onClick={() => toggleMetric(m.id)}
        aria-pressed={on}
        className="focus-ring relative w-full overflow-hidden px-5 py-5 text-left"
      >
        {/* Active blue highlight (also carries the glow shadow). */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 bg-gradient-to-br from-[#2563EB] via-[#3B82F6] to-[#60A5FA] transition-opacity ${
            lit ? "opacity-100" : "opacity-0"
          }`}
          style={{
            transitionDuration: fadeDur,
            transitionTimingFunction: "ease-out",
            boxShadow: "0 10px 30px rgba(37, 99, 235, 0.30)",
          }}
        />
        <span
          aria-hidden="true"
          className={`absolute right-4 top-4 transition-colors ${
            on ? "text-white" : "text-[#1D4ED8] dark:text-[#7CA1F3]"
          }`}
          style={{
            transitionDuration: fadeDur,
            filter: on
              ? "none"
              : "drop-shadow(0 0 6px rgba(29, 78, 216, 0.35))",
          }}
        >
          <Icon d={m.badge} className="h-5 w-5" strokeWidth={2} />
        </span>
        <div className="relative">
          <p
            className={`pr-10 text-xs font-semibold uppercase tracking-[0.05em] transition-colors ${
              on ? "text-white" : "text-[#1E40AF] dark:text-[#7CA1F3]"
            }`}
            style={{ transitionDuration: fadeDur }}
          >
            {m.label}
          </p>
          <p
            className={`mt-2 font-bold text-[34px] leading-none tracking-tight tabular-nums transition-colors ${
              on
                ? "text-white"
                : m.id === "risk" && verdict === "safe_for_now"
                  ? "text-safe"
                  : "text-fg"
            }`}
            style={{ transitionDuration: fadeDur }}
          >
            {m.value}
          </p>
          {(m.custom || m.deltaText) && (
            <div className="mt-3">
              {m.custom ?? <DeltaPill up={m.delta} text={m.deltaText} />}
            </div>
          )}
          {/* Click-to-reveal explanation, expanding smoothly. */}
          <div
            className={`grid transition-[grid-template-rows] ease-out ${
              on ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
            }`}
            style={{ transitionDuration: fadeDur }}
          >
            <div className="overflow-hidden">
              <p className="pt-2.5 pr-6 text-xs leading-relaxed text-white/90">
                {m.explain}
              </p>
            </div>
          </div>
        </div>
      </button>
    );
  })}
</Card>

              {/* Row 2: chart + ring column */}
              <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
                {savedChecks.length > 0 && (
                  <Card className="reveal bleed-bl p-5 lg:col-span-2">
                    <Eyebrow>Saved checks</Eyebrow>
                    <ul className="mt-3 space-y-2">
                      {savedChecks.slice(0, 5).map((s) => (
                        <li
                          key={`${s.chain}:${s.address}`}
                          className="flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-pill px-2.5 py-2"
                        >
                          <span className="shrink-0 rounded-md border border-edge bg-card px-1.5 py-0.5 text-[10px] uppercase text-fg">
                            {s.chain === "eth" ? "EVM" : s.chain}
                          </span>
                          <span className="min-w-0 flex-1 truncate font-mono-app text-[11px] text-faint">
                            {s.address.slice(0, 10)}…{s.address.slice(-6)}
                          </span>
                          <span
                            className={`shrink-0 text-[10px] uppercase tracking-wide ${
                              s.verdict === "exposed"
                                ? "text-[#DC2626] dark:text-[#EF4444]"
                                : s.verdict === "safe_for_now"
                                  ? "text-safe"
                                  : "text-faint"
                            }`}
                          >
                            {s.label}
                          </span>
                          <span className="hidden shrink-0 text-[10px] text-faint sm:inline">
                            {new Date(s.savedAt).toLocaleDateString()}
                          </span>
                          <button
                            type="button"
                            onClick={() => runCheck(s.address)}
                            className="focus-ring shrink-0 rounded-lg border border-edge bg-card px-2 py-1 text-[10px] text-faint hover:text-fg"
                          >
                            Recheck
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              persistSaved(savedChecks.filter((x) => x !== s))
                            }
                            aria-label={`Remove saved check ${s.address}`}
                            className="focus-ring shrink-0 rounded-lg p-1 text-[10px] text-faint hover:text-fg"
                          >
                            ✕
                          </button>
                        </li>
                      ))}
                    </ul>
                  </Card>
                )}
                <Card className="reveal bleed-bl p-5 lg:col-span-2">
                  <Eyebrow>Network Reference</Eyebrow>
                  <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-bold text-[34px] leading-none tracking-tight tabular-nums">
                        {refNums ? refNums.net : "27.1%"}
                      </p>
                      <p className="mt-1.5 text-xs text-[#475569] dark:text-[rgba(255,255,255,0.64)]">
                        Global Bitcoin Public-Key Exposure (Reference)
                      </p>
                      <a
                        href="https://bitcoinops.org/en/topics/quantum-resistance/"
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Reference: Bitcoin Optech — Quantum resistance"
                        className="mt-1 inline-block text-[11px] font-medium text-[#2563EB] dark:text-[#7CA1F3] underline decoration-[#2563EB]/40 underline-offset-2 hover:decoration-[#2563EB]"
                      >
                        Source ↗
                      </a>
                    </div>
                    <span className="text-[11px] text-[#475569] dark:text-[rgba(255,255,255,0.64)]">
                Illustrative projection
              </span>
                  </div>
                  <TrendChart theme="light" />
              <p className="mt-2 text-xs text-[#64748B] dark:text-[rgba(255,255,255,0.64)]">
                Illustrative projection toward the 2027 migration window. The
                27.1% is a reference figure, not a point on this line.
              </p>
                </Card>

                <div className="flex flex-col gap-4">
                  <Card className="reveal bleed-tr p-5">
                    <Eyebrow>Quantum Safety</Eyebrow>
                    <div className="mt-1">
                      <TickRing verdict={verdict} />
                    </div>
                    <div className="mt-2 flex items-center justify-center gap-5 text-[11px] text-faint">
                      <span
                        className={`flex items-center gap-1.5 ${
                          verdict === "safe_for_now"
                            ? "text-safe"
                            : verdict === "exposed"
                              ? "opacity-45"
                              : ""
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-safe" /> Safe for now
                      </span>
                      <span
                        className={`flex items-center gap-1.5 ${
                          verdict === "exposed"
                            ? "text-danger"
                            : verdict === "safe_for_now"
                              ? "opacity-45"
                              : ""
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-danger" /> Exposed
                      </span>
                    </div>
                  </Card>
                </div>
              </div>

              {/* Row 3: breakdown / latest check */}
              <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Card className="reveal p-5">
                  <Eyebrow>Chain Breakdown</Eyebrow>
                  <p className="mt-1 text-xs text-faint">Global reference by chain</p>
                  <div className="mt-5 space-y-4">
                    {[
                      { label: "BTC", pct: 27 },
                      { label: "ETH", pct: 12 },
                      { label: "SOL", pct: 100 },
                    ].map((row) => (
                      <div key={row.label}>
                        <div className="mb-1.5 flex justify-between text-[11px]">
                          <span className="inline-flex items-center gap-1.5 text-faint">
                            <CoinMark chain={row.label} size={14} />
                            {row.label}
                          </span>
                          <span className="font-semibold tabular-nums text-[#090E1A] dark:text-white">{row.pct}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-pill">
                          <div
                            className="h-full rounded-full bg-fg/60 transition-all"
                            style={{ width: `${row.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 flex items-center gap-4 border-t border-edge pt-3 text-[11px] text-faint">
                    <span className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-fg/60" /> Exposed
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-pill ring-1 ring-inset ring-edge" />
                      No key exposed
                    </span>
                  </div>
                </Card>

                <Card className="reveal flex flex-col p-5">
                  <Eyebrow>Latest Check</Eyebrow>
                  <div key={verdict ?? "none"} className="reveal-in mt-3 flex-1">
                    {[
                      {
                        k: "Date",
                        v: checkedAt ? checkedAt.toLocaleString() : "—",
                      },
                      {
                        k: "Address",
                        v: result ? result.address : "—",
                        mono: true,
                      },
                      {
                        k: "Chain",
                        v: result
                          ? result.chain === "eth"
                            ? "EVM"
                            : result.chain.toUpperCase()
                          : "—",
                      },
                    ].map((row) => (
                      <div
                        key={row.k}
                        className="flex items-center justify-between gap-3 border-b border-edge/70 py-2.5 text-xs"
                      >
                        <span className="text-faint">{row.k}</span>
                        {row.k === "Chain" && result ? (
                          <span
                            className="inline-flex items-center gap-1.5 font-medium"
                            title={row.v}
                          >
                            <CoinMark chain={result.chain} size={14} />
                            {row.v}
                          </span>
                        ) : (
                          <span
                            className={`truncate text-right ${row.mono ? "font-mono-app text-[14px] text-[#090E1A] dark:text-white" : ""}`}
                            title={row.v}
                          >
                            {row.v}
                          </span>
                        )}
                      </div>
                    ))}
                    <div className="flex items-center justify-between py-2.5 text-xs">
                      <span className="text-faint">Status</span>
                      {statusPill ? (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] ${statusPill.cls}`}
                        >
                          {statusPill.label}
                        </span>
                      ) : (
                        <span className="text-faint">—</span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={result ? () => setDetailsOpen(true) : undefined}
                    disabled={!result}
                    className="focus-ring mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border-[#E2E8F0] dark:border-[rgba(255,255,255,0.10)] bg-white dark:bg-[#0B0B0B] px-3 py-2 text-xs text-fg transition hover:border-royal hover:text-royal disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-[#E2E8F0] dark:border-[rgba(255,255,255,0.10)] disabled:hover:text-fg"
                  >
                    {result ? (
                      <>
                        View Details <Icon d={icons.arrow} className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      "Run a Quick Check first."
                    )}
                  </button>
                </Card>
              </div>
            </div>
          )}

          {view === "calendar" && (
            <div className="mx-auto max-w-2xl">
              <h2 className="text-xl tracking-tight">Quantum Calendar</h2>
              <p className="mt-1 text-[13px] text-faint">
                Key milestones on the path to post-quantum crypto.
              </p>
              <div className="mt-5 space-y-3">
                {MILESTONES.map((m) => (
                  <Card key={m.title} className="reveal flex items-center gap-4 p-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg border border-edge bg-pill px-2.5 py-1 text-xs font-semibold">
                          {m.year}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] ${m.statusCls}`}
                        >
                          {m.status}
                        </span>
                      </div>
                      <p className="mt-2 text-sm font-medium">{m.title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-faint">{m.body}</p>
                      {m.source ? (
                        <a
                          href={m.source}
                          target="_blank"
                          rel="noreferrer"
                          className="focus-ring mt-1.5 inline-block text-[11px] text-royal hover:text-[#1E40AF] dark:text-[#7CA1F3]"
                        >
                          Official source ↗
                        </a>
                      ) : (
                        <span className="mt-1.5 inline-block text-[11px] text-faint">
                          Reference — projected
                        </span>
                      )}
                    </div>
                    <MilestoneArt kind={m.art} />
                  </Card>
                ))}
              </div>

              <div className="mt-8">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-fg">
                    Live Quantum &amp; Crypto News
                  </p>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-faint">
                      {newsUpdatedAt ? `Updated ${newsUpdatedAt}` : "External sources"}
                    </span>
                    <button
                      type="button"
                      onClick={loadNews}
                      aria-label="Refresh news"
                      className="focus-ring rounded-lg p-1 text-faint transition hover:text-fg"
                    >
                      <Icon
                        d={icons.refresh}
                        className={`h-3.5 w-3.5 ${newsBusy ? "animate-spin" : ""}`}
                      />
                    </button>
                  </div>
                </div>
                {newsError ? (
                  <button
                    type="button"
                    onClick={loadNews}
                    className="focus-ring mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-edge px-4 py-4 text-sm text-faint transition hover:border-royal/50 hover:text-royal"
                  >
                    Couldn&apos;t load feeds. Retry ↻
                  </button>
                ) : news.length === 0 ? (
                  <p className="mt-3 text-xs text-faint">
                    No recent items matched the quantum keywords.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {news.map((n) => (
                      <Card key={n.link} className="reveal p-4">
                        <a
                          href={n.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="focus-ring text-sm leading-snug hover:text-royal"
                        >
                          {n.title} ↗
                        </a>
                        <p className="mt-1 text-[11px] text-faint">
                          {n.source}
                          {n.pubDate
                            ? ` · ${new Date(n.pubDate).toLocaleDateString()}`
                            : ""}
                        </p>
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {view === "ask" && (
            <div className="mx-auto flex max-w-2xl flex-col">
              <div>
                <h2 className="text-xl tracking-tight">Ask Salvus</h2>
                <p className="mt-1 text-xs text-faint">
                  Questions about quantum cryptography, Salvus, or wallet
                  privacy.
                </p>
              </div>
              {aiLive === true && (
                <p className="mt-2 inline-flex items-center gap-1.5 self-start rounded-full border border-safe/30 bg-safe/10 px-2.5 py-1 text-[11px] text-safe">
                  <span
                    className="live-orb h-1.5 w-1.5 rounded-full bg-emerald-500"
                    aria-hidden="true"
                  />
                  Salvus AI — live answers
                </p>
              )}
              {aiLive === false && (
                <p className="mt-2 inline-flex items-center gap-1.5 self-start rounded-full border border-edge bg-pill px-2.5 py-1 text-[11px] text-faint">
                  Salvus AI — guided answers (AI service unavailable)
                </p>
              )}

              {/* Chat panel: scroll area on top, input pinned at the bottom */}
              <div className="mt-4 flex min-h-[420px] flex-col rounded-2xl border border-edge bg-card p-4">
                <div className="flex flex-1 flex-col overflow-y-auto">
{messages.length === 0 && (
                    <div className="mt-auto flex flex-col items-start gap-3 pb-1">
                      <p className="text-xs text-faint">
                        Ask about quantum cryptography or how Salvus works.
                      </p>
                      {CHIPS.map((question) => (
                        <button
                          key={question}
                          type="button"
                          onClick={() => sendQuestion(question)}
                          className="focus-ring w-full rounded-xl border border-edge bg-pill px-3.5 py-2.5 text-left text-xs text-fg transition hover:border-royal hover:text-royal"
                        >
                          {question}
                        </button>
                      ))}
                    </div>
                  )}
                  {messages.map((m, i) => (
                    <div
                      key={i}
                      className={`mb-3 flex ${
                        m.role === "user"
                          ? "justify-end"
                          : "justify-start"
                      }`}
                    >
                      <div
                        className={`flex max-w-[80%] flex-col ${
                          m.role === "user" ? "items-end" : "items-start"
                        }`}
                      >
                        <div
                          className={`whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                            m.role === "user"
                              ? "rounded-br-md bg-royal text-white"
                              : "rounded-bl-md border border-edge bg-pill text-fg"
                          }`}
                        >
                          {m.role === "salvus" && typed && typed.idx === i ? (
                            <span>
                              {m.text.slice(0, typed.n)}
                              <span
                                className="cursor-blink ml-0.5 inline-block h-3.5 w-[2px] translate-y-0.5 bg-royal"
                                aria-hidden="true"
                              />
                            </span>
                          ) : (
                            m.text
                          )}
                        </div>
                        {m.role === "salvus" && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-2">
                            {(!typed || typed.idx !== i) && (
                              <button
                                type="button"
                                onClick={() => copyAnswer(i, m.text)}
                                className="focus-ring inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] text-faint transition hover:text-royal"
                              >
                                <svg
                                  viewBox="0 0 24 24"
                                  className="h-3 w-3"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="2"
                                  aria-hidden="true"
                                >
                                  <rect x="9" y="9" width="11" height="11" rx="2" />
                                  <path
                                    d="M5 15V5a2 2 0 0 1 2-2h10"
                                    strokeLinecap="round"
                                  />
                                </svg>
                                {copiedIdx === i ? "Copied!" : "Copy"}
                              </button>
                            )}
                            {(!typed || typed.idx !== i) &&
                              !m.text.startsWith("Connection problem") &&
                              followUpsFor(m.text).map((f) => (
                                <button
                                  key={f}
                                  type="button"
                                  disabled={sending}
                                  onClick={() => sendQuestion(f)}
                                  className="focus-ring rounded-full border border-edge bg-card px-2.5 py-1 text-[11px] text-royal transition hover:border-royal disabled:opacity-50"
                                >
                                  {f}
                                </button>
                              ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {sending && (
                    <div className="flex justify-start">
                      <div className="flex items-center gap-2 rounded-2xl border border-edge bg-pill px-3.5 py-2.5 text-sm text-faint">
                        <span>Salvus AI is thinking</span>
                        <span className="flex items-center gap-1" aria-hidden="true">
                          <span className="think-dot h-1.5 w-1.5 rounded-full bg-royal" />
                          <span className="think-dot h-1.5 w-1.5 rounded-full bg-royal" />
                          <span className="think-dot h-1.5 w-1.5 rounded-full bg-royal" />
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center gap-2 border-t border-edge pt-3">
                  <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") sendQuestion(question);
                    }}
                    placeholder="Ask about quantum cryptography…"
                    aria-label="Ask Salvus a question"
                    disabled={sending}
                    className="focus-ring h-11 min-w-0 flex-1 rounded-xl border border-edge bg-card px-3 text-sm placeholder:text-[13px] placeholder:text-faint disabled:opacity-60 sm:px-3.5 sm:placeholder:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => sendQuestion(question)}
                    disabled={sending || !question.trim()}
                    className="focus-ring h-11 rounded-xl bg-ink px-4 text-sm text-white transition hover:bg-royal disabled:opacity-50"
                  >
                    Send
                  </button>
                </div>
              </div>

              <p className="mt-3 text-center text-[11px] text-faint">
                Educational only. Not financial or security advice.
              </p>
            </div>
          )}

                {view === "readiness" && (
        <div className="mx-auto w-full max-w-[860px]">
          <Eyebrow>Quantum Readiness Index</Eyebrow>
          <h2 className="mt-1 text-xl tracking-tight text-fg">
            Which chains are ready for post-quantum?
          </h2>
          <p className="mt-1 text-[13px] text-faint">
            Curated reference of public PQC migration status and exposure
            across major ecosystems. Not live chain data.
          </p>

          <div className="reveal mt-4 flex flex-wrap gap-2">
            {[
              `Chains tracked: ${READINESS.length}`,
              `PQC-native: ${READINESS.filter((c) => c.category === "PQC-native").length}`,
              `Reference readiness: ${getAverageReadiness()}%`,
            ].map((s) => (
              <span
                key={s}
                className="rounded-full border border-edge bg-pill px-3 py-1 text-[11px] text-faint"
              >
                {s}
              </span>
            ))}
          </div>

          <div className="reveal mt-4 flex flex-wrap gap-1.5">
            {(["All", "L1", "L2", "PQC-native"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setReadinessFilter(f)}
                className={`focus-ring rounded-full px-3 py-1.5 font-semibold text-xs tracking-[0.05em] ${
                  readinessFilter === f
                    ? "bg-active text-royal"
                    : "text-faint"
                }`}
              >
                {f}
              </button>
            ))}
          </div>

          <div className="mt-4 flex flex-col gap-3">
            {READINESS.filter(
              (c) => readinessFilter === "All" || c.category === readinessFilter,
            ).sort((a, b) => b.score - a.score).map((c) => {
              const statusCls =
                c.status === "PQC-native"
                  ? "bg-safe/15 text-safe"
                  : c.status === "In research"
                    ? "bg-royal/15 text-royal"
                    : c.status === "Inherits Ethereum"
                      ? "bg-pill text-faint"
                      : "bg-warn/15 text-warn";
              const barColor =
                c.status === "PQC-native"
                  ? "#059669"
                  : c.status === "In research"
                    ? "#1D4ED8"
                    : c.status === "Inherits Ethereum"
                      ? "#64748B"
                      : "#F59E0B";
              // Cubic ease-out shared by the score readout and the bar
              // fill so the number and the bar land together.
              const eased = 1 - Math.pow(1 - readinessProg, 3);
              return (
                <Card key={c.id} className="reveal p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={
                          "flex h-8 w-8 shrink-0 items-center justify-center border border-edge bg-white dark:bg-[#0B0B0B]" +
 // Fhenix's mark is near-black; keep a white tile behind it in dark mode.
 (c.id === "fhenix" ? " dark:bg-white" : "") +
                          // SVG logos carry their own exact brand corners —
                          // never clip them with CSS radius.
                          (c.logo.endsWith(".svg")
                            ? ""
                            : " overflow-hidden rounded-lg")
                        }
                      >
                        <img
                          src={c.logo}
                          alt=""
                          className={
                            c.logo.endsWith(".svg")
                              ? "h-7 w-7"
                              : "h-6 w-6 object-contain"
                          }
                        />
                      </span>
                      <span className="rounded-md border border-edge bg-pill px-2 py-0.5 font-semibold text-[11px] uppercase tracking-[0.05em] text-fg">
                        {c.category}
                      </span>
                      <span className="text-sm text-fg">
                        {c.name}
                      </span>
                      <span className="text-xs text-faint">{c.ticker}</span>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] ${statusCls}`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <div className="mt-3 flex items-center gap-3">
                    <span className="w-11 shrink-0 text-right font-bold text-sm tracking-tight tabular-nums text-fg">
                      {Math.round(c.score * eased)}
                      <span className="ml-px text-[10px] font-normal text-faint">
                        %
                      </span>
                    </span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-pill">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${eased * c.score}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-fg">
                    <span className="font-semibold">Scheme:</span> {c.scheme}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-faint">
                    {c.exposure}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-faint">
                    <span className="font-semibold">Roadmap:</span> {c.roadmap}{" "}
                    <span className="font-semibold">Timeline:</span>{" "}
                    {c.timeline}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-3">
                    {c.sources.map((s) => (
                      <a
                        key={s.url}
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="focus-ring text-[11px] text-royal hover:text-[#1E40AF] dark:text-[#7CA1F3]"
                      >
                        {s.label} ↗
                      </a>
                    ))}
                  </div>
                </Card>
              );
            })}
          </div>

          <p className="mt-6 text-[11px] leading-relaxed text-faint">
            Curated reference compiled from public announcements and
            documentation. Project claims are marked and should be verified
            independently. No Q-Day date is known; migration windows are
            projections. Not financial advice.
          </p>
          <p className="mt-2 text-[11px] text-faint">
            Last reviewed: Dec 2026
          </p>
        </div>
      )}

{view === "help" && helpPane}
{view === "docs" && docsPane}
                  </main>
        </div>
      </div>

      {/* ---------- Quick Check modal ---------- */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => setModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quick address check"
            className="w-full max-w-sm rounded-2xl border border-edge bg-card p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-sm font-medium">Quick Check</p>
            <label htmlFor="quick-address" className="mt-4 mb-2 block text-xs text-faint">
              Wallet address
            </label>
            <input
              id="quick-address"
              ref={inputRef}
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") runCheck(address);
              }}
              placeholder="Paste a wallet address"
              disabled={loading}
              className="focus-ring font-mono-app h-11 w-full rounded-xl border border-edge bg-pill px-3.5 text-sm placeholder:text-faint disabled:opacity-60"
            />
            <p className="mt-2 flex items-start gap-1.5 text-xs leading-snug text-[#B45309] dark:text-[#F59E0B]">
              <svg
                viewBox="0 0 24 24"
                className="mt-px h-3.5 w-3.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path
                  d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>Public address only. Never enter a seed phrase or private key.</span>
            </p>
            {error && (
              <p className="mt-2 text-xs text-danger" role="alert">
                {error}
              </p>
            )}
            <button
              type="button"
              onClick={() => runCheck(address)}
              disabled={loading}
              className="focus-ring mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-ink px-4 text-sm text-white shadow-sm transition hover:bg-royal disabled:opacity-70"
            >
              {loading && (
                <span
                  className="spinner inline-block h-4 w-4 rounded-full border-2 border-white/40 border-t-white"
                  aria-hidden="true"
                />
              )}
              {loading ? "Checking..." : "Check"}
            </button>
          </div>
        </div>
      )}

      {/* ---------- Result modal (verdict banner; shared by Quick Check + View Details) ---------- */}
      {detailsOpen &&
        result &&
        verdict &&
        (() => {
          const d = insightsFor(result, verdict);
          const banner = {
            exposed: { bg: "#EF4444", icon: "⚠️", label: "AT RISK" },
            safe_for_now: { bg: "#059669", icon: "✅", label: "SAFE FOR NOW" },
            no_private_key: { bg: "#7A7F8A", icon: "🔒", label: "NO PRIVATE KEY" },
            unknown: { bg: "#F59E0B", icon: "❓", label: "COULDN'T VERIFY" },
          invalid: { bg: "#B45309", icon: "⛔", label: "INVALID ADDRESS" },
          }[verdict];
          const isTaproot =
            result.chain === "btc" &&
            result.address.toLowerCase().startsWith("bc1p");
          const nextStepMap = {
            exposed: SPENT_BTC_MIGRATION_ADVICE,
            safe_for_now:
              "No action needed yet — keep watching before you spend.",
            no_private_key: "No private key is exposed. Not applicable.",
            unknown: "Verify the address format or try again.",
          invalid: INVALID_ADDRESS_ACTION,
          };
          const nextStep =
    verdict === "exposed" && isTaproot
      ? "Taproot addresses expose the public key by design. If you want an unexposed Bitcoin address today, use a fresh native SegWit (bc1q) or legacy (1…) address that has never spent — and avoid spending from it until you intend to migrate. Do not use a new Taproot address (bc1p)."
      : verdict === "exposed" && result.chain === "sol"
        ? "Every Solana address is an Ed25519 public key, so exposure is inherent to the chain's current address model. Moving to another Solana address does not remove this exposure."
        : verdict === "exposed" && result.chain === "eth"
          ? EVM_MIGRATION_ADVICE
          : verdict === "unknown" && result.chain === "eth" && result.evmPartial
          ? EVM_PARTIAL_FAILURE_MESSAGE
          : verdict === "unknown" && result.chain === "trx"
            ? "Use a BTC, ETH, L2, or SOL address."
            : nextStepMap[verdict];
          const shortAddr =
            result.address.length > 16
              ? `${result.address.slice(0, 8)}…${result.address.slice(-6)}`
              : result.address;
          return (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(0,0,0,0.55)] p-4 backdrop-blur-sm"
              onClick={() => closeDetails(true)}
            >
              <div
                ref={resultModalRef}
                role="dialog"
                aria-modal="true"
                aria-label="Check result"
                onClick={(e) => e.stopPropagation()}
                className="modal-in max-h-[85vh] w-full max-w-[480px] overflow-y-auto rounded-2xl border border-edge bg-white dark:bg-[#0B0B0B] p-5 shadow-[0_24px_64px_rgba(0,0,0,0.35)] backdrop-blur-xl"
              >
                <div
                  className="flex items-center justify-between rounded-xl px-4 py-3 text-white"
                  style={{ backgroundColor: banner.bg }}
                >
                  <span className="flex items-center gap-2 text-sm uppercase tracking-wide">
                    <span aria-hidden="true">{banner.icon}</span>
                    {banner.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => closeDetails(true)}
                    aria-label="Close"
                    className="focus-ring rounded-lg p-1 text-white/80 transition hover:text-white"
                  >
                    ✕
                  </button>
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <span className="shrink-0 rounded-md border border-edge bg-pill px-2 py-0.5 text-[11px] uppercase text-fg">
                    {result.chain === "eth" ? "EVM" : result.chain}
                  </span>
                  <span className="font-mono-app min-w-0 flex-1 break-all text-xs text-faint">
                    {shortAddr}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyAddress(result.address)}
                    className="focus-ring shrink-0 rounded-lg border border-edge bg-pill px-2 py-1 text-[11px] text-faint hover:text-fg"
                    aria-label="Copy full address"
                  >
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
                  {/* Save/Share are skipped for unsupported or invalid results. */}
                  {result.chain !== "trx" &&
                    result.chain !== "unknown" &&
                    verdict !== "invalid" &&
                    verdict !== "unknown" && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={toggleSaved}
                          className="focus-ring inline-flex items-center gap-1 rounded-lg border border-edge bg-pill px-2 py-1 text-[11px] text-faint hover:text-fg"
                          aria-label={savedChecks.some((s) => s.chain === result.chain && s.address === result.address)
                            ? "Remove saved check"
                            : "Save check"}
                        >
                          <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <path d="M6 3h12v18l-6-4-6 4V3z" strokeLinejoin="round" />
                          </svg>
                          {savedChecks.some((s) => s.chain === result.chain && s.address === result.address)
                            ? "Saved"
                            : "Save"}
                        </button>
                        <button
                          type="button"
                          onClick={shareResult}
                          className="focus-ring inline-flex items-center gap-1 rounded-lg border border-edge bg-pill px-2 py-1 text-[11px] text-faint hover:text-fg"
                          aria-label="Copy share link"
                        >
                          <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <circle cx="6" cy="12" r="2.5" />
                            <circle cx="18" cy="6" r="2.5" />
                            <circle cx="18" cy="18" r="2.5" />
                            <path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6" />
                          </svg>
                          {linkCopied ? "Link copied" : "Share link"}
                        </button>
                        <span className="text-[10px] text-faint">
                          Share link includes the address
                        </span>
                      </div>
                    )}

                {checkedAt && (
                  <p className="mt-3 text-xs text-faint">
                    Checked {checkedAt.toLocaleString()}
                  </p>
                )}

                <p className="mt-4 text-sm leading-relaxed text-fg">{d.text}</p>

                <div className="mt-3 rounded-xl border border-edge bg-pill p-3">
                  <p className="text-[10px] uppercase tracking-[0.12em] text-faint">
                    Recommended next step
                  </p>
                  <p className="mt-1 text-sm text-fg">{nextStep}</p>
                </div>

                <p className="mt-4 border-t border-edge pt-3 text-[11px] leading-relaxed text-faint">
                  Exposure reflects public-key visibility on-chain. No CRQC
                  exists today; this is forward-looking risk.
                </p>

                <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => {
                      setDetailsOpen(false);
                      openQuickCheck();
                    }}
                    className="focus-ring flex-1 rounded-xl bg-ink px-3 py-2.5 text-xs text-white transition hover:bg-royal"
                  >
                    Check another address
                  </button>
                  <button
                    type="button"
                    onClick={() => closeDetails(true)}
                    className="focus-ring flex-1 rounded-xl border border-edge bg-pill px-3 py-2.5 text-xs transition hover:bg-active"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

    </div>
  );
}
