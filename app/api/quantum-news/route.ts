import { NextResponse } from "next/server";

// Server-side aggregation of public RSS feeds. Revalidate hourly.
export const revalidate = 3600;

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
      });
      if (!res.ok) throw new Error(`${feed.name}: HTTP ${res.status}`);
      return parseItems(await res.text(), feed.name);
    }),
  );

  const all = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  const filtered = all.filter((item) => KEYWORDS.test(item.title));
  return NextResponse.json(filtered.slice(0, 12));
}