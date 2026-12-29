export type ReadinessStatus =
  | "PQC-native"
  | "In research"
  | "No public plan"
  | "Inherits Ethereum";

export interface ChainReadiness {
  id: string;
  name: string;
  ticker: string;
  category: "L1" | "L2" | "PQC-native";
  status: ReadinessStatus;
  score: number; // 0-100
  scheme: string;
  exposure: string;
  roadmap: string;
  timeline: string;
  sources: { label: string; url: string }[];
  lastReviewed: string;
  // Local path under public/ to the official chain logo.
  logo: string;
}

// Curated reference scores. The average of these nine scores is 38.4,
// which the dashboard "Quantum Readiness" card reads via
// getAverageReadiness() — single source of truth.
export const READINESS: ChainReadiness[] = [
  {
    id: "bitcoin",
    logo: "/logos/bitcoin.png",
    name: "Bitcoin",
    ticker: "BTC",
    category: "L1",
    status: "In research",
    score: 26,
    scheme: "ECDSA secp256k1 / Schnorr (Taproot)",
    exposure:
      "Taproot and P2PK public keys are on-chain by design; ~27.1% of supply sits in exposed addresses (reference).",
    roadmap:
      "No activated post-quantum signature scheme; ongoing research and BIP discussions.",
    timeline:
      "No confirmed mainnet date. 2027 is a projected industry migration window — not a known Q-Day.",
    sources: [
      { label: "Bitcoin BIPs", url: "https://github.com/bitcoin/bips" },
      { label: "Bitcoin Optech", url: "https://bitcoinops.org" },
    ],
    lastReviewed: "Dec 2026",
  },
  {
    id: "ethereum",
    logo: "/logos/ethereum.png",
    name: "Ethereum",
    ticker: "ETH",
    category: "L1",
    status: "In research",
    score: 32,
    scheme: "ECDSA secp256k1",
    exposure:
      "Any EOA that has sent a transaction has its public key on-chain; EIP-7702 delegated EOAs still rely on secp256k1.",
    roadmap:
      "Ethereum Foundation post-quantum research; no scheduled mainnet signature migration.",
    timeline: "Long-term research; no confirmed date.",
    sources: [
      { label: "ethereum.org roadmap", url: "https://ethereum.org/roadmap" },
      {
        label: "EF research",
        url: "https://ethereum.org/en/research/",
      },
    ],
    lastReviewed: "Dec 2026",
  },
  {
    id: "solana",
    logo: "/logos/solana.png",
    name: "Solana",
    ticker: "SOL",
    category: "L1",
    status: "No public plan",
    score: 10,
    scheme: "Ed25519",
    exposure:
      "Every Solana address is an Ed25519 public key, so every account is inherently exposed.",
    roadmap:
      "No public account-model migration to post-quantum signatures.",
    timeline: "None announced.",
    sources: [{ label: "solana.com/docs", url: "https://solana.com/docs" }],
    lastReviewed: "Dec 2026",
  },
  {
    id: "base",
    logo: "/logos/base.svg",
    name: "Base",
    ticker: "BASE",
    category: "L2",
    status: "Inherits Ethereum",
    score: 23,
    scheme: "ECDSA secp256k1 (EVM)",
    exposure:
      "EOAs exposed after first outgoing tx; contracts have no private key.",
    roadmap:
      "Inherits Ethereum account model; readiness depends on Ethereum research and L2 adoption.",
    timeline: "Follows Ethereum; no independent date.",
    sources: [{ label: "base.org docs", url: "https://docs.base.org" }],
    lastReviewed: "Dec 2026",
  },
  {
    id: "arbitrum",
    logo: "/logos/arbitrum.jpg",
    name: "Arbitrum",
    ticker: "ARB",
    category: "L2",
    status: "Inherits Ethereum",
    score: 23,
    scheme: "ECDSA secp256k1 (EVM)",
    exposure:
      "EOAs exposed after first outgoing tx; contracts have no private key.",
    roadmap:
      "Inherits Ethereum account model; readiness depends on Ethereum research and L2 adoption.",
    timeline: "Follows Ethereum; no independent date.",
    sources: [
      { label: "Arbitrum docs", url: "https://docs.arbitrum.io" },
    ],
    lastReviewed: "Dec 2026",
  },
  {
    id: "optimism",
    logo: "/logos/optimism.png",
    name: "Optimism",
    ticker: "OP",
    category: "L2",
    status: "Inherits Ethereum",
    score: 23,
    scheme: "ECDSA secp256k1 (EVM)",
    exposure:
      "EOAs exposed after first outgoing tx; contracts have no private key.",
    roadmap:
      "Inherits Ethereum account model; readiness depends on Ethereum research and L2 adoption.",
    timeline: "Follows Ethereum; no independent date.",
    sources: [
      { label: "Optimism docs", url: "https://docs.optimism.io" },
    ],
    lastReviewed: "Dec 2026",
  },
  {
    id: "polygon",
    logo: "/logos/polygon.png",
    name: "Polygon",
    ticker: "POL",
    category: "L2",
    status: "Inherits Ethereum",
    score: 24,
    scheme: "ECDSA secp256k1 (EVM)",
    exposure:
      "EOAs exposed after first outgoing tx; contracts have no private key.",
    roadmap:
      "Inherits Ethereum account model; readiness depends on Ethereum research and L2 adoption.",
    timeline: "Follows Ethereum; no independent date.",
    sources: [{ label: "Polygon docs", url: "https://docs.polygon.technology" }],
    lastReviewed: "Dec 2026",
  },
  {
    id: "fhenix",
    logo: "/logos/fhenix-light.svg",
    name: "Fhenix",
    ticker: "FHE",
    category: "PQC-native",
    status: "PQC-native",
    score: 95,
    scheme: "Lattice-based FHE (CoFHE)",
    exposure:
      "Lattice-based cryptography belongs to the NIST post-quantum family; protocol designed for post-quantum resilience.",
    roadmap: "PQC-native architecture.",
    timeline: "Live on Ethereum/Arbitrum via CoFHE.",
    sources: [
      { label: "fhenix.io", url: "https://fhenix.io" },
      { label: "docs.fhenix.io", url: "https://docs.fhenix.io" },
    ],
    lastReviewed: "Dec 2026",
  },
  {
    id: "qanplatform",
    logo: "/logos/qanplatform.png",
    name: "QANplatform",
    ticker: "QAN",
    category: "PQC-native",
    status: "PQC-native",
    score: 90,
    scheme:
      "Lattice-based signatures (ML-DSA/Dilithium family — project claim)",
    exposure:
      "Project positions itself as quantum-resistant; independent verification recommended.",
    roadmap: "PQC-native L1.",
    timeline: "None announced.",
    sources: [
      { label: "qanplatform.com", url: "https://qanplatform.com" },
    ],
    lastReviewed: "Dec 2026",
  },
];

// Rounded average readiness score (38.4) — the dashboard reads this.
export function getAverageReadiness(): number {
  const sum = READINESS.reduce((acc, c) => acc + c.score, 0);
  return Math.round((sum / READINESS.length) * 10) / 10;
}