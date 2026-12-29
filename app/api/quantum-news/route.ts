import { NextResponse } from "next/server";

// Server-side aggregation of public RSS feeds. Revalidate every 5 min so
// new headlines roll through quickly.
export const revalidate = 300;

type NewsItem = {
  title: string;
  link: string;
  pubDate: string;
  source: string;
};

const FEEDS = [
  { name: "NIST", url: "https://www.nist.gov/rss.xml" },
  { name: "The Quantum Insider", url: "https://thequantuminsider.com/feed/" },
  { name: "arXiv quant-ph", url: "http://export.arxiv.org/rss/quant-ph" },
];

const KEYWORDS =
  /quantum|post-quantum|pqc|cryptograph|nist|shor|lattice|signature|migration/i;

// Named + numeric HTML entities that show up raw in RSS titles/links.
const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ldquo: "“",
  rdquo: "”",
  lsquo: "‘",
  rsquo: "’",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  laquo: "«",
  raquo: "»",
  copy: "©",
  reg: "®",
  trade: "™",
  deg: "°",
  middot: "·",
  bull: "•",
};

function decodeEntities(input: string): string {
  return input.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, ent) => {
    if (ent.startsWith("#x") || ent.startsWith("#X")) {
      const cp = parseInt(ent.slice(2), 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : match;
    }
    if (ent.startsWith("#")) {
      const cp = parseInt(ent.slice(1), 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : match;
    }
    return NAMED_ENTITIES[ent.toLowerCase()] ?? match;
  });
}

function parseItems(xml: string, source: string): NewsItem[] {
  const items: NewsItem[] = [];
  const blocks = xml.match(/<item[\s\S]*?<\/item>/g) ?? [];
  for (const block of blocks) {
    const title = decodeEntities(
      (
        block.match(
          /<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/,
        ) ?? []
      )[1]?.trim() ?? "",
    );
    const link = decodeEntities(
      (block.match(/<link>([\s\S]*?)<\/link>/) ?? [])[1]?.trim() ?? "",
    );
    const pubDate = (
      block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) ?? []
    )[1]?.trim();
    if (title && link) {
      items.push({ title, link, pubDate: pubDate ?? "", source });
    }
  }
  return items;
}

export async function GET() {
  const results = await Promise.allSettled(
    FEEDS.map(async (feed) => {
      const res = await fetch(feed.url, {
        signal: AbortSignal.timeout(8000),
        headers: { "User-Agent": "Salvus/1.0 (quantum exposure dashboard)" },
        next: { revalidate: 300 },
      });
      if (!res.ok) throw new Error(`${feed.name}: HTTP ${res.status}`);
      return parseItems(await res.text(), feed.name);
    }),
  );

  const all = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  const filtered = all.filter((item) => KEYWORDS.test(item.title));

  // Dedupe cross-feed reposts by link or title.
  const seenLink = new Set<string>();
  const seenTitle = new Set<string>();
  const deduped = filtered.filter((item) => {
    const lk = item.link.toLowerCase();
    const tk = item.title.toLowerCase();
    if (seenLink.has(lk) || seenTitle.has(tk)) return false;
    seenLink.add(lk);
    seenTitle.add(tk);
    return true;
  });

  // Newest first; undated items sink to the bottom instead of the top.
  // The cap keeps the feed rolling: oldest headlines drop off as new ones
  // arrive.
  const sorted = deduped.sort((a, b) => {
    const ta = Date.parse(a.pubDate);
    const tb = Date.parse(b.pubDate);
    return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
  });

  return NextResponse.json(sorted.slice(0, 12), {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=300",
    },
  });
}