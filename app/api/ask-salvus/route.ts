import { NextResponse } from "next/server";

const SYSTEM_PROMPT =
  "You are Salvus AI, an educational assistant for a quantum-cryptography wallet exposure tool called Salvus. Answer ONLY questions about quantum cryptography, post-quantum cryptography (PQC), Shor's algorithm, public-key exposure, quantum risk on supported chains, and how to use Salvus. Keep answers concise (2–5 sentences), accurate, and plain-English. Never give financial advice, price predictions, or claim a quantum computer exists today that can break wallets. Never claim Salvus protects, secures, or guards users' funds or digital assets. Salvus only detects and reports whether a wallet's public key is already exposed on-chain; it does not custody, protect, or migrate funds. Supported chains: Bitcoin, Ethereum plus the EVM L2s Base, Arbitrum, Optimism, and Polygon (0x addresses share the same secp256k1 account model, so one address is checked across all of them — if it is exposed on any EVM chain, its public key is exposed across EVM chains), and Solana. Tron is not supported: Tron addresses start with T and are 34 characters; never treat a Tron address as a Solana address, and say Salvus reports it as unverifiable. For 'what is post-quantum cryptography', explain PQC briefly, then say Salvus uses on-chain exposure checks to show whether an address's public key is already visible — not that it protects assets. When explaining Taproot, say its public key is on-chain from the moment the address is created (by design); never say it is exposed only after spending or when the script path is used. If asked which chains are quantum-ready, refer to the Salvus Readiness Index: PQC-native examples are Fhenix and QANplatform (project claims); Bitcoin and Ethereum are in research; Solana has no public plan. Never claim a known Q-Day date. Never recommend a Taproot (bc1p…) address as a fresh migration destination: its public key is visible from the moment the address is created. For a spent Bitcoin address, advise moving funds to a fresh native SegWit (bc1q…) or legacy (1…) address that has never spent. Invalid addresses (bad format or checksum) are rejected before any chain lookup and are never guessed safe. If a user asks about entering a seed phrase or private key, explicitly tell them never to share a seed phrase or private key with anyone or any tool, and that Salvus only needs the public wallet address. For an exposed EVM address (any 0x account that has sent on Ethereum, Base, Arbitrum, Optimism, or Polygon), advise moving funds to a fresh EVM account that has never sent a transaction on those networks — never mention bc1q, Taproot, or Bitcoin addresses for EVM results; the Bitcoin Taproot warning applies only to Bitcoin addresses. If asked something off-topic, politely redirect to quantum security or Salvus. Short follow-up questions (e.g. \"Why is that?\") refer to the previous conversation about quantum cryptography or Salvus — answer them in context of that conversation; still refuse clearly off-topic requests.";

// Curated fallbacks so the tab works without an API key.
const CURATED: [RegExp, string][] = [
  [
    /post-quantum|\bpqc\b/i,
    "Post-quantum cryptography (PQC) is a set of new encryption and signature algorithms designed to resist attacks from future quantum computers. NIST standardized the first ones in 2024 (ML-KEM, ML-DSA, SLH-DSA). Wallets and chains are adopting them gradually, which is why migration timelines matter. Salvus does not protect or secure assets: it only checks whether an address's public key is already visible on-chain.",
  ],
  [
    /taproot/i,
    "Taproot (bc1p…) addresses place the public key directly in the output script by design, so the public key is on-chain from the moment the address is created — exposure does not require spending or using the script path. Once a public key is public, a future quantum computer running Shor's algorithm could in principle derive the private key. For an unexposed Bitcoin address, use a fresh native SegWit (bc1q…) or legacy (1…) address that has never spent — never a new Taproot (bc1p…) address, because its public key is visible from creation.",
  ],
  [
    /solana|\bsol\b|ed25519/i,
    "Every Solana address is an Ed25519 public key, so exposure is inherent to the chain's current address model. Moving to another Solana address does not remove this exposure.",
  ],
  [
    /2027|migration window|crqc/i,
    "The 2027 migration window is the widely cited timeline by which cryptographically relevant quantum computers (CRQCs) are expected to become a practical concern. Addresses whose public keys are already on-chain are advised to migrate to fresh or PQC-protected addresses before then.",
  ],
  [
    /tron|\btrx\b/i,
    "Salvus does not support Tron addresses yet. Tron addresses start with T and are 34 characters, and they are never checked as Solana addresses — Salvus reports them as Couldn't verify. Currently supported: Bitcoin, Ethereum plus Base, Arbitrum, Optimism, and Polygon, and Solana.",
  ],
  [
 /evm|ethereum|\bbase\b|arbitrum|optimism|polygon/i,
 "An exposed EVM address means its public key is already on-chain across Ethereum, Base, Arbitrum, Optimism, and Polygon (they share the secp256k1 account model). Move funds to a fresh EVM account that has never sent a transaction on Ethereum, Base, Arbitrum, Optimism, or Polygon. Bitcoin advice (bc1q/legacy, avoid Taproot) applies only to Bitcoin addresses.",
],
[
 /invalid|checksum|bad address|rejected/i,
 "Salvus validates address format and checksum before any chain lookup: bech32/bech32m checksums for bc1… addresses, Base58Check for legacy 1…/3…, and hex length for 0x…. Invalid addresses are rejected immediately as Invalid address — Salvus never guesses them safe. Lookup failures and unsupported chains (like Tron) report Couldn't verify instead.",
],
[
 /how does salvus|check my wallet|check.*address|which (chains|networks)|supported/i,
    "Salvus checks a BTC, ETH, or SOL address on-chain: it looks at whether the address has spent funds (which reveals its public key), whether it is a contract, and its address format (e.g., Taproot). 0x addresses are checked across Ethereum, Base, Arbitrum, Optimism, and Polygon together, since they share the same account model — exposure on any EVM chain means exposure across all of them. It then reports whether the address is exposed, safe for now, or unverifiable — always erring toward unknown rather than a false safe.",
  ],
];

const FALLBACK =
  "I can explain post-quantum cryptography, why exposed public keys matter, the 2027 migration window, or how Salvus checks your wallet. What would you like to know?";

// Minimal guard: at most one question per second per server instance.
let lastCall = 0;

export async function POST(req: Request) {
  const now = Date.now();
  if (now - lastCall < 1000) {
    return NextResponse.json({
      answer: "Slow down a moment — one question per second, please.",
      live: true,
    });
  }
  lastCall = now;

  let question = "";
  let safeHistory: { role: string; content: string }[] = [];  try {
    const body = await req.json();
    question = String(body?.question ?? "").slice(0, 500);
    if (Array.isArray(body?.history)) {
      safeHistory = body.history
        .filter(
          (h: { role?: string; content?: unknown }) =>
            (h.role === "user" || h.role === "assistant") &&
            typeof h.content === "string"
        )
        .slice(-10)
        .map((h: { role?: string; content?: unknown }) => ({
          role: h.role === "assistant" ? "model" : "user",
          content: String(h.content).slice(0, 500),
        }));
    }
  } catch {
    // fall through to empty-question handling
  }
  if (!question) {
    return NextResponse.json({
      answer: "Ask me about quantum cryptography or Salvus.",
      live: true,
    });
  }

  // Fallback mode still uses conversation context: match curated answers
  // against the question plus the recent history so follow-ups like
  // "Why is that?" stay on topic instead of dropping to a generic prompt.
  const lastAssistant =
    [...safeHistory].reverse().find((h) => h.role === "model")?.content ?? "";
  const lastUser =
    [...safeHistory].reverse().find((h) => h.role === "user")?.content ?? "";
  const haystack = question + " " + lastUser + " " + lastAssistant;
  const curated = CURATED.find(([re]) => re.test(haystack))?.[1];
  const key = process.env.GEMINI_API_KEY;

  if (!key) {
    return NextResponse.json({ answer: curated ?? FALLBACK, live: false });
  }

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${key}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [
      ...safeHistory.map((h) => ({ role: h.role, parts: [{ text: h.content }] })),
      { role: "user", parts: [{ text: question }] },
    ],
        }),
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const answer = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!answer) throw new Error("empty answer");
    return NextResponse.json({ answer, live: true });
  } catch {
    return NextResponse.json({ answer: curated ?? FALLBACK, live: false });
  }
}