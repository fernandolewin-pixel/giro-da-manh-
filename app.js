const today = new Intl.DateTimeFormat("pt-BR",{weekday:"long",day:"2-digit",month:"long",year:"numeric"}).format(new Date());
document.getElementById("today-label").textContent = today.charAt(0).toUpperCase()+today.slice(1);
const button = document.getElementById("run-button");
const status = document.getElementById("status-message");
const newsArea = document.getElementById("news-area");
const sourceSelect = document.getElementById("source-select");
const sourceNews = document.getElementById("source-news");
let latestSourceItems = [];

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function formatDate(value) {
  return new Intl.DateTimeFormat("pt-BR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(value));
}
function renderSourceNews() {
  const selectedSource = sourceSelect.value;
  const list = selectedSource === "all" ? latestSourceItems : latestSourceItems.filter(item => item.source === selectedSource);
  if (!latestSourceItems.length) { sourceNews.innerHTML = '<p class="source-placeholder">Execute o Giro para carregar as publicações disponíveis de cada veículo.</p>'; return; }
  if (!list.length) { sourceNews.innerHTML = '<p class="source-placeholder">Nenhuma publicação recente disponível para este veículo nesta busca.</p>'; return; }
  sourceNews.innerHTML = list.slice(0,30).map(item => `<article class="source-item"><div class="news-meta"><span class="category">${escapeHtml(item.category)}</span><span>${escapeHtml(item.source)}</span><span>${formatDate(item.publishedAt)}</span></div><h3>${escapeHtml(item.title)}</h3><a href="${escapeHtml(item.link)}" target="_blank" rel="noopener noreferrer">Abrir publicação ↗</a></article>`).join("");
}
sourceSelect.addEventListener("change", renderSourceNews);
function renderNews(items) {
  const sections = [
    { name: "Política", subtitle: "Governo, Congresso e decisões públicas", keys: ["Política"] },
    { name: "Economia & Negócios", subtitle: "Mercado, empresas, emprego e indicadores", keys: ["Economia"] },
    { name: "Mundo & Geopolítica", subtitle: "Relações internacionais e conflitos", keys: ["Mundo"] },
    { name: "Sociedade, Ciência & Tecnologia", subtitle: "Educação, inovação e cotidiano", keys: ["Sociedade", "Tecnologia", "Ciência", "Educação", "Cultura"] }
  ];
  if (!items.length) {
    newsArea.className = "empty-state";
    newsArea.innerHTML = '<div class="empty-icon">!</div><h3>Nenhuma manchete encontrada</h3><p>Os feeds não retornaram matérias dentro das últimas 24 horas nesta tentativa. Tente novamente mais tarde.</p>';
    return;
  }
  newsArea.className = "editorial-sections";
  newsArea.innerHTML = sections.map(section => {
    const group = items.filter(item => section.keys.includes(item.category));
    if (!group.length) return "";
    return `<section class="editorial-section"><header class="section-heading"><div><span class="section-kicker">EDITORIA</span><h3>${section.name}</h3><p>${section.subtitle}</p></div><span class="section-total">${group.length} ${group.length === 1 ? "NOTÍCIA" : "NOTÍCIAS"}</span></header><div class="section-cards">${group.map(item => `<article class="news-card"><div class="news-meta"><span class="category">${escapeHtml(item.category)}</span><span>${escapeHtml(item.source)}</span><span>${formatDate(item.publishedAt)}</span></div><h4>${escapeHtml(item.title)}</h4>${item.description ? `<p>${escapeHtml(item.description)}</p>` : '<p>O feed não disponibilizou um resumo desta matéria. Abra o link para consultar a publicação original.</p>'}<a href="${escapeHtml(item.link)}" target="_blank" rel="noopener noreferrer">Ler no veículo original ↗</a></article>`).join("")}</div></section>`;
  }).join("");
}
button.addEventListener("click", async () => {
  button.disabled = true;
  button.innerHTML = '<span class="button-icon">↻</span> Buscando notícias...';
  status.textContent = "Consultando os feeds jornalísticos e filtrando as últimas 24 horas.";
  try {
    const response = await fetch("/api/giro");
    if (!response.ok) throw new Error("Não foi possível consultar os feeds.");
    const data = await response.json();
    renderNews(data.items || []);
    latestSourceItems = data.sourceItems || data.items || [];
    renderSourceNews();
    const time = new Intl.DateTimeFormat("pt-BR",{hour:"2-digit",minute:"2-digit"}).format(new Date(data.generatedAt));
    status.textContent = (data.items?.length || 0) + " notícias selecionadas às " + time + ". " + (data.failedFeeds ? data.failedFeeds + " feed(s) não responderam." : "Todos os feeds consultados responderam.");
  } catch (error) {
    status.textContent = "Não foi possível buscar as notícias agora. " + error.message + " Tente novamente.";
  } finally {
    button.disabled = false;
    button.innerHTML = '<span class="button-icon">↻</span> Executar Giro da Manhã';
  }
});