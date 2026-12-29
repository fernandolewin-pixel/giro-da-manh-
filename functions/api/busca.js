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
function normalize(value) {
  return String(value || "").toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
function parse(xml, feed) {
  const blocks = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || [];
  return blocks.map(block => {
    const title = tag(block, "title");
    const link = tag(block, "link") || (block.match(/<link[^>]*href=["']([^"']+)/i) || [])[1] || "";
    const dateText = tag(block, "pubDate") || tag(block, "published") || tag(block, "dc:date") || tag(block, "date");
    const date = dateText ? new Date(dateText) : null;
    const description = tag(block, "description") || tag(block, "content:encoded") || tag(block, "summary");
    if (!title || !/^https?:\/\//i.test(link) || !date || Number.isNaN(date.getTime())) return null;
    if (/^(assista ao|assista à|ao vivo:|veja ao vivo|programação|novela|horóscopo)/i.test(title)) return null;
    return { title, link, publishedAt: date.toISOString(), description: description.slice(0, 650), source: feed.name, category: feed.category };
  }).filter(Boolean);
}
function decodeBytes(buffer, contentType = "") {
  const bytes = new Uint8Array(buffer);
  const declared = (contentType.match(/charset=([^;]+)/i) || [])[1]?.trim().toLowerCase();
  const head = new TextDecoder("ascii").decode(bytes.slice(0, 300));
  const xmlEncoding = (head.match(/encoding=["']([^"']+)/i) || [])[1]?.toLowerCase();
  const encoding = declared || xmlEncoding;
  if (encoding && !["utf-8", "utf8"].includes(encoding)) { try { return new TextDecoder(encoding).decode(bytes); } catch {} }
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { return new TextDecoder("windows-1252").decode(bytes); }
}
export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") || "").trim();
  if (query.length < 2) return Response.json({ error: "Digite pelo menos dois caracteres." }, { status: 400 });
  if (query.length > 100) return Response.json({ error: "A pesquisa é muito longa." }, { status: 400 });
  const stopwords = new Set(["a","o","as","os","de","do","da","dos","das","em","no","na","nos","nas","por","para","com","e","ou","um","uma","uns","umas","ao","aos","à","às","sobre","entre"]);
  const terms = normalize(query).split(/[^a-z0-9]+/).filter(term => term && !stopwords.has(term));
  if (!terms.length) return Response.json({ error: "Digite um assunto mais específico." }, { status: 400 });
  // Além dos feeds editoriais fixos, pesquisa o assunto em agregadores amplos.
  // O filtro abaixo exige todos os termos relevantes, em vez de aceitar qualquer palavra isolada.
  const dynamicFeeds = [
    { name: "Google Notícias", category: "Busca geral", url: "https://news.google.com/rss/search?q=" + encodeURIComponent(terms.length > 1 ? '"' + query + '"' : query) + "&hl=pt-BR&gl=BR&ceid=BR:pt-419" },
    { name: "Google News (internacional)", category: "Internacional", url: "https://news.google.com/rss/search?q=" + encodeURIComponent(terms.length > 1 ? '"' + query + '"' : query) + "&hl=en-US&gl=US&ceid=US:en" },
    { name: "Bing Notícias", category: "Busca geral", url: "https://www.bing.com/news/search?q=" + encodeURIComponent(terms.length > 1 ? '"' + query + '"' : query) + "&format=rss&setlang=pt-br" }
  ];
  const searchFeeds = [...FEEDS, ...dynamicFeeds];
  const results = await Promise.allSettled(searchFeeds.map(async feed => {
    const response = await fetch(feed.url, { signal: AbortSignal.timeout(11000), headers: { "User-Agent": "Mozilla/5.0 (compatible; Observatorio360/1.0; RSS reader)", "Accept": "application/rss+xml, application/xml, text/xml" } });
    if (!response.ok) throw new Error(feed.name + " respondeu " + response.status);
    return parse(decodeBytes(await response.arrayBuffer(), response.headers.get("content-type") || ""), feed);
  }));
  const all = results.flatMap(result => result.status === "fulfilled" ? result.value : []);
  const tokenize = value => normalize(value).split(/[^a-z0-9]+/).filter(Boolean);
  const matches = all.map(item => {
    const titleWords = tokenize(item.title);
    const titleSet = new Set(titleWords);
    const bodySet = new Set(tokenize(item.description));
    const allInTitle = terms.every(term => titleSet.has(term));
    // Para buscas com vários termos, não basta que apareçam espalhados no resumo:
    // todos os termos principais precisam estar no título da notícia.
    const allInArticle = terms.length === 1
      ? titleSet.has(terms[0]) || bodySet.has(terms[0])
      : allInTitle;
    const titleHits = terms.filter(term => titleSet.has(term)).length;
    const bodyHits = terms.filter(term => bodySet.has(term)).length;
    const relevance = (allInTitle ? 100 : 0) + titleHits * 10 + bodyHits;
    return { ...item, relevance, allInTitle, allInArticle };
  }).filter(item => item.allInArticle)
    .sort((a,b) => b.relevance - a.relevance || new Date(b.publishedAt) - new Date(a.publishedAt));
  const unique = [];
  const seen = new Set();
  for (const item of matches) {
    const key = normalize(item.title);
    if (!seen.has(key)) { seen.add(key); unique.push(item); }
  }
  return Response.json({
    query, generatedAt: new Date().toISOString(), totalFound: unique.length,
    failedFeeds: results.filter(result => result.status === "rejected").length,
    items: unique.slice(0, 150)
  }, { headers: { "Cache-Control": "public, max-age=60, s-maxage=120, stale-while-revalidate=300", "Access-Control-Allow-Origin": "*" } });
}