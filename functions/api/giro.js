const FEEDS = [
  { name: "Estadão", category: "Política", url: "https://www.estadao.com.br/arc/outboundfeeds/feeds/rss/sections/politica/" },
  { name: "Estadão", category: "Economia", url: "https://www.estadao.com.br/arc/outboundfeeds/feeds/rss/sections/economia/" },
  { name: "Estadão", category: "Mundo", url: "https://www.estadao.com.br/arc/outboundfeeds/feeds/rss/sections/internacional/" },
  { name: "O Globo", category: "Política", url: "https://oglobo.globo.com/rss/oglobo/politica" },
  { name: "O Globo", category: "Economia", url: "https://oglobo.globo.com/rss/oglobo/economia" },
  { name: "O Globo", category: "Mundo", url: "https://oglobo.globo.com/rss/oglobo/mundo" },
  { name: "Valor Econômico", category: "Economia", url: "https://valor.globo.com/rss/valor" },
  { name: "Folha de S.Paulo", category: "Política", url: "https://feeds.folha.uol.com.br/poder/rss091.xml" },
  { name: "Folha de S.Paulo", category: "Economia", url: "https://feeds.folha.uol.com.br/mercado/rss091.xml" },
  { name: "G1", category: "Sociedade", url: "https://g1.globo.com/rss/g1/" },
  { name: "G1", category: "Tecnologia", url: "https://g1.globo.com/rss/g1/tecnologia/" },
  { name: "G1", category: "Mundo", url: "https://g1.globo.com/rss/g1/mundo/" },
  { name: "CNN Brasil", category: "Política", url: "https://www.cnnbrasil.com.br/politica/feed/" },
  { name: "CNN Brasil", category: "Economia", url: "https://www.cnnbrasil.com.br/economia/feed/" },
  { name: "BBC News", category: "Mundo", url: "https://feeds.bbci.co.uk/portuguese/rss.xml" },
  { name: "Poder360", category: "Política", url: "https://www.poder360.com.br/feed/" },
  { name: "Reuters", category: "Economia", url: "https://www.reutersagency.com/feed/?best-topics=business-finance&post_type=best" },
  { name: "Reuters", category: "Mundo", url: "https://www.reutersagency.com/feed/?best-topics=world&post_type=best" }
];

function decodeFeedBytes(buffer, contentType = "") {
  const bytes = new Uint8Array(buffer);
  const declared = (contentType.match(/charset=([^;]+)/i) || [])[1]?.trim().toLowerCase();
  const xmlHead = new TextDecoder("ascii").decode(bytes.slice(0, 300));
  const xmlEncoding = (xmlHead.match(/encoding=["']([^"']+)/i) || [])[1]?.toLowerCase();
  const encoding = declared || xmlEncoding;
  if (encoding && !["utf-8", "utf8"].includes(encoding)) {
    try { return new TextDecoder(encoding).decode(bytes); } catch {}
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

function decode(value = "") {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}
function tag(block, name) {
  const match = block.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + name + ">", "i"));
  return match ? decode(match[1]) : "";
}
function parseItems(xml, feed) {
  const blocks = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];
  return blocks.map(block => {
    const title = tag(block, "title");
    const link = tag(block, "link") || (block.match(/<link[^>]*href=["']([^"']+)/i) || [])[1] || "";
    const dateText = tag(block, "pubDate") || tag(block, "published") || tag(block, "dc:date") || tag(block, "date");
    const date = dateText ? new Date(dateText) : null;
    const description = tag(block, "description") || tag(block, "content:encoded") || tag(block, "summary");
    if (!title || !link || !date || Number.isNaN(date.getTime())) return null;
    if (/^(assista ao|assista à|ao vivo:|veja ao vivo|acompanhe ao vivo|g1 em 1 minuto|programação|novela|capítulo de|horóscopo|resultado da loteria)/i.test(title) || /\b(tv suba[eé]|bahia meio dia|jornal hoje|bom dia [a-z ]+)\b/i.test(title)) return null;
    return { title, link, publishedAt: date.toISOString(), description: description.slice(0, 520), source: feed.name, category: feed.category };
  }).filter(item => item.title && /^https?:\/\//i.test(item.link) && item.publishedAt);
}
function key(text) {
  return text.toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
}
function choose(items) {
  const now = Date.now(), cutoff = now - 24 * 60 * 60 * 1000;
  const fresh = items.filter(x => new Date(x.publishedAt).getTime() <= now + 10 * 60 * 1000 && new Date(x.publishedAt).getTime() >= cutoff);
  const seen = new Set();
  const unique = fresh.filter(x => {
    const k = key(x.title);
    if (seen.has(k)) return false;
    seen.add(k); return true;
  }).sort((a,b) => new Date(b.publishedAt) - new Date(a.publishedAt));
  const selected = [], sourceCount = {}, categoryCount = {};
  const targets = ["Política", "Economia", "Mundo", "Sociedade", "Tecnologia"];
  // First ensure a spread across the main editorial areas.
  for (const category of targets) {
    const candidate = unique.find(x => x.category === category && (sourceCount[x.source] || 0) < 2);
    if (candidate && selected.length < 7) {
      selected.push(candidate); sourceCount[candidate.source] = (sourceCount[candidate.source] || 0) + 1;
      categoryCount[category] = 1;
    }
  }
  for (const item of unique) {
    if (selected.length >= 7) break;
    if (selected.some(x => x.link === item.link) || (sourceCount[item.source] || 0) >= 2) continue;
    selected.push(item); sourceCount[item.source] = (sourceCount[item.source] || 0) + 1;
    categoryCount[item.category] = (categoryCount[item.category] || 0) + 1;
  }
  return selected.sort((a,b) => new Date(b.publishedAt) - new Date(a.publishedAt));
}
export async function onRequestGet() {
  const results = await Promise.allSettled(FEEDS.map(async feed => {
    const response = await fetch(feed.url, { signal: AbortSignal.timeout(8000), headers: { "User-Agent": "Observatorio360/1.0 (RSS reader)", "Accept": "application/rss+xml, application/xml, text/xml" } });
    if (!response.ok) throw new Error(feed.name + " respondeu " + response.status);
    return parseItems(decodeFeedBytes(await response.arrayBuffer(), response.headers.get("content-type") || ""), feed);
  }));
  const items = results.flatMap(r => r.status === "fulfilled" ? r.value : []);
  const selected = choose(items);
  const failed = results.filter(r => r.status === "rejected").length;
  return Response.json({
    generatedAt: new Date().toISOString(),
    windowHours: 24,
    totalFound: items.length,
    failedFeeds: failed,
    items: selected,
    sourceItems: items.sort((a,b) => new Date(b.publishedAt) - new Date(a.publishedAt))
  }, { headers: { "Cache-Control": "public, max-age=45, s-maxage=90, stale-while-revalidate=240", "Access-Control-Allow-Origin": "*" } });
}
