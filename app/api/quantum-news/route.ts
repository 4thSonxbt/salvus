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

function parseItems(xml: string, source: string): NewsItem[] {
  const items: NewsItem[] = [];
  const blocks = xml.match(/<item[\s\S]*?<\/item>/g) ?? [];
  for (const block of blocks) {
    const title = (
      block.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/) ?? []
    )[1]?.trim();
    const link = (block.match(/<link>([\s\S]*?)<\/link>/) ?? [])[1]?.trim();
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