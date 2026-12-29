const today = new Intl.DateTimeFormat("pt-BR",{weekday:"long",day:"2-digit",month:"long",year:"numeric"}).format(new Date());
document.getElementById("today-label").textContent = today.charAt(0).toUpperCase()+today.slice(1);
const button = document.getElementById("run-button");
const status = document.getElementById("status-message");
const newsArea = document.getElementById("news-area");
const sourceSelect = document.getElementById("source-select");
const sourceNews = document.getElementById("source-news");
let latestSourceItems = [];
const sourceChecks = [...document.querySelectorAll('input[name="home-source"]')];
const selectedSources = () => sourceChecks.filter(input => input.checked).map(input => input.value);
function updateSourceSelection() {
  const count = selectedSources().length;
  document.getElementById("source-selection-count").textContent = count + (count === 1 ? " fonte selecionada" : " fontes selecionadas");
}
sourceChecks.forEach(input => input.addEventListener("change", updateSourceSelection));
document.getElementById("select-all-sources").addEventListener("click", () => { sourceChecks.forEach(input => input.checked = true); updateSourceSelection(); });
document.getElementById("clear-sources").addEventListener("click", () => { sourceChecks.forEach(input => input.checked = false); updateSourceSelection(); });
updateSourceSelection();

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function formatDate(value) {
  return new Intl.DateTimeFormat("pt-BR",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(value));
}
function renderSourceNews() {
  const selectedSource = sourceSelect.value;
  const allowed = selectedSources();
  const list = (selectedSource === "all" ? latestSourceItems : latestSourceItems.filter(item => item.source === selectedSource)).filter(item => allowed.includes(item.source))
    .slice().sort((a,b) => new Date(b.publishedAt) - new Date(a.publishedAt));
  if (!latestSourceItems.length) {
    sourceNews.innerHTML = '<p class="source-placeholder">Execute o Giro para carregar as publicações disponíveis de cada veículo.</p>';
    return;
  }
  if (!list.length) {
    sourceNews.innerHTML = '<p class="source-placeholder">Nenhuma publicação recente disponível para este veículo nesta busca.</p>';
    return;
  }
  const order = ["Política","Economia","Mundo","Esportes","Cotidiano","Sociedade","Tecnologia","Ciência","Cultura","Educação","Outros"];
  const groups = new Map();
  list.forEach(item => {
    const category = item.category || "Outros";
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(item);
  });
  const categories = [...groups.keys()].sort((a,b) => {
    const ai = order.indexOf(a), bi = order.indexOf(b);
    return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi) || a.localeCompare(b,"pt-BR");
  });
  sourceNews.innerHTML = categories.map(category => {
    const items = groups.get(category);
    return '<section class="source-category"><header class="section-heading"><div><span class="section-kicker">EDITORIA</span><h3>' + escapeHtml(category) + '</h3></div><span class="section-total">' + items.length + (items.length === 1 ? ' NOTÍCIA' : ' NOTÍCIAS') + '</span></header><div class="source-category-list">' + items.map(item => '<article class="source-item"><div class="news-meta"><span class="category">' + escapeHtml(category) + '</span><span>' + escapeHtml(item.source) + '</span><span>' + formatDate(item.publishedAt) + '</span></div><h3>' + escapeHtml(item.title) + '</h3>' + (item.description ? '<p>' + escapeHtml(item.description) + '</p>' : '') + '<a href="' + escapeHtml(item.link) + '" target="_blank" rel="noopener noreferrer">Abrir publicação ↗</a></article>').join("") + '</div></section>';
  }).join("");
}
sourceSelect.addEventListener("change", renderSourceNews);

function renderPrincipal(items) {
  const words = value => String(value || "").toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").split(/[^a-z0-9]+/).filter(w => w.length > 4 && !["sobre","ainda","depois","durante","contra","governo","brasil","nesta","neste","entre","apenas","segundo","apos","antes"].includes(w));
  let winner = null, scoreBest = 0;
  for (const item of items) {
    const terms = new Set(words(item.title));
    const related = items.filter(other => other.source !== item.source && words(other.title).filter(w => terms.has(w)).length >= 2);
    const score = new Set(related.map(x => x.source)).size;
    if (score > scoreBest) { winner = {item,related}; scoreBest = score; }
  }
  const target = document.getElementById("principal-content");
  if (winner && scoreBest > 0) {
    const links = [winner.item,...winner.related].slice(0,4);
    target.className = "principal-card";
    target.innerHTML = '<span class="principal-label">MANCHETES POSSIVELMENTE RELACIONADAS</span><h3>'+escapeHtml(winner.item.title)+'</h3><p>Encontramos publicações semelhantes em '+scoreBest+' outro(s) veículo(s). Compare as coberturas abaixo.</p><div class="principal-links">'+links.map(x => '<a href="'+escapeHtml(x.link)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(x.source)+' ↗</a>').join("")+'</div><small>Associação automática por semelhança de títulos; não é confirmação de que todas as matérias tratam do mesmo acontecimento.</small>';
  } else {
    target.className = "feature-placeholder";
    target.innerHTML = '<b>Ainda não há cobertura cruzada suficiente.</b><p>Quando diferentes veículos publicarem manchetes semelhantes, o assunto poderá aparecer aqui.</p>';
  }
}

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
  renderPrincipal(items);
  newsArea.innerHTML = sections.map(section => {
    const group = items.filter(item => section.keys.includes(item.category));
    if (!group.length) return "";
    return `<section class="editorial-section"><header class="section-heading"><div><span class="section-kicker">EDITORIA</span><h3>${section.name}</h3><p>${section.subtitle}</p></div><span class="section-total">${group.length} ${group.length === 1 ? "NOTÍCIA" : "NOTÍCIAS"}</span></header><div class="section-cards">${group.map(item => `<article class="news-card"><div class="news-meta"><span class="category">${escapeHtml(item.category)}</span><span>${escapeHtml(item.source)}</span><span>${formatDate(item.publishedAt)}</span></div><h4>${escapeHtml(item.title)}</h4>${item.description ? `<p>${escapeHtml(item.description)}</p>` : '<p>O feed não disponibilizou um resumo desta matéria. Abra o link para consultar a publicação original.</p>'}<a href="${escapeHtml(item.link)}" target="_blank" rel="noopener noreferrer">Ler no veículo original ↗</a></article>`).join("")}</div></section>`;
  }).join("");
}
button.addEventListener("click", async () => {
  const allowedSources = selectedSources();
  if (!allowedSources.length) { status.textContent = "Selecione pelo menos uma fonte antes de executar o Giro."; return; }
  button.disabled = true;
  button.innerHTML = '<span class="button-icon">↻</span> Buscando notícias...';
  status.textContent = "Consultando os feeds jornalísticos e filtrando as últimas 24 horas.";
  try {
    const response = await fetch("/api/giro");
    if (!response.ok) throw new Error("Não foi possível consultar os feeds.");
    const data = await response.json();
    const allowed = selectedSources();
    const filteredItems = (data.items || []).filter(item => allowed.includes(item.source));
    renderNews(filteredItems);
    latestSourceItems = (data.sourceItems || data.items || []).filter(item => allowed.includes(item.source));
    renderSourceNews();
    const time = new Intl.DateTimeFormat("pt-BR",{hour:"2-digit",minute:"2-digit"}).format(new Date(data.generatedAt));
    status.textContent = (filteredItems.length || 0) + " notícias selecionadas de " + allowed.length + " fonte(s) às " + time + ". " + (data.failedFeeds ? data.failedFeeds + " feed(s) não responderam." : "Todos os feeds consultados responderam.");
  } catch (error) {
    status.textContent = "Não foi possível buscar as notícias agora. " + error.message + " Tente novamente.";
  } finally {
    button.disabled = false;
    button.innerHTML = '<span class="button-icon">↻</span> EXECUTAR O GIRO DA MANHÃ';
  }
});
function cleanAIText(value = "") {
  let text = String(value);
  const finalMarker = text.lastIndexOf("<|channel|>final");
  if (finalMarker >= 0) text = text.slice(finalMarker + 16);
  text = text.replace(/<\|[^|]*\|>/g, " ");
  text = text.replace(/\\r\\n|\\n|\\r/g, "\n").replace(/\r\n?/g, "\n");
  text = text.replace(/^\s*Responder\s*[—:-]?\s*/i, "");
  text = text.replace(/^\s*[\x60]{3}(?:markdown|md|text)?\s*/i, "").replace(/\s*[\x60]{3}\s*$/i, "");
  return text.split("\n").map(line => line.trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
function renderAIAnswer(container, rawText) {
  container.replaceChildren();
  const text = cleanAIText(rawText);
  const lines = text.split("\n");
  let list = null;
  const addInline = (parent, value) => {
    const parts = value.split(/(\*\*[^*]+\*\*)/g);
    parts.forEach(part => {
      if (part.startsWith("**") && part.endsWith("**")) {
        const strong = document.createElement("strong");
        strong.textContent = part.slice(2, -2);
        parent.appendChild(strong);
      } else if (part) parent.appendChild(document.createTextNode(part));
    });
  };
  let firstHeading = true;
  lines.forEach(line => {
    const value = line.trim();
    if (!value) { list = null; return; }
    const heading = value.match(/^#{1,3}\s+(.+)$/);
    const bullet = value.match(/^(?:[-*•])\s+(.+)$/);
    if (heading) {
      list = null;
      const h = document.createElement(firstHeading ? "h2" : "h3");
      firstHeading = false;
      addInline(h, heading[1]);
      container.appendChild(h);
    } else if (bullet) {
      if (!list) { list = document.createElement("ul"); container.appendChild(list); }
      const li = document.createElement("li");
      addInline(li, bullet[1]);
      list.appendChild(li);
    } else {
      list = null;
      const p = document.createElement("p");
      addInline(p, value);
      container.appendChild(p);
    }
  });
}
async function askGiroAI({ mode, question, reference = "", source = "", topic = "", statusId, answerId, submitButton }) {
  const statusEl = document.getElementById(statusId);
  const answerEl = document.getElementById(answerId);
  if (!question.trim()) { statusEl.textContent = "Escreva sua pergunta antes de enviar."; return; }
  submitButton.disabled = true;
  const originalButton = submitButton.innerHTML;
  submitButton.textContent = "CONSULTANDO A IA...";
  statusEl.textContent = "Preparando a resposta. Isso pode levar alguns segundos.";
  answerEl.hidden = true;
  answerEl.replaceChildren();
  try {
    const response = await fetch("/api/ia", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode, question, reference, source, topic })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Não foi possível consultar a IA.");
    const answer = document.createElement("div");
    answer.className = "ai-answer-text";
    renderAIAnswer(answer, data.answer);
    answerEl.appendChild(answer);
    if (data.sources?.length) {
      const heading = document.createElement("h4");
      heading.textContent = "Fontes encontradas";
      answerEl.appendChild(heading);
      data.sources.forEach(item => {
        const link = document.createElement("a");
        link.href = item.link;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = item.title + " ↗";
        answerEl.appendChild(link);
      });
    }
    answerEl.hidden = false;
    statusEl.textContent = data.warning || "Resposta gerada pela IA. Confira as fontes antes de compartilhar informações.";
  } catch (error) {
    statusEl.textContent = error.message;
  } finally {
    submitButton.disabled = false;
    submitButton.innerHTML = originalButton;
  }
}
document.getElementById("news-question-form").addEventListener("submit", event => {
  event.preventDefault();
  askGiroAI({
    mode: "news",
    reference: document.getElementById("news-reference").value,
    source: document.getElementById("news-source").value,
    question: document.getElementById("news-question").value,
    statusId: "news-ai-status",
    answerId: "news-ai-answer",
    submitButton: event.currentTarget.querySelector("button[type=submit]")
  });
});
document.getElementById("knowledge-form").addEventListener("submit", event => {
  event.preventDefault();
  askGiroAI({
    mode: "knowledge",
    topic: document.getElementById("knowledge-topic").value,
    question: document.getElementById("knowledge-question").value,
    statusId: "knowledge-ai-status",
    answerId: "knowledge-ai-answer",
    submitButton: event.currentTarget.querySelector("button[type=submit]")
  });
});


const radarForm = document.getElementById("radar-form");
const radarInput = document.getElementById("radar-query");
const radarButton = document.getElementById("radar-button");
const radarStatus = document.getElementById("radar-status");
const radarResults = document.getElementById("radar-results");
radarForm.addEventListener("submit", async event => {
  event.preventDefault();
  const query = radarInput.value.trim();
  if (query.length < 2) return;
  radarButton.disabled = true;
  radarButton.textContent = "PESQUISANDO...";
  radarStatus.textContent = "Consultando diferentes veículos jornalísticos. Isso pode levar alguns segundos.";
  radarResults.innerHTML = "";
  try {
    const response = await fetch("/api/busca?q=" + encodeURIComponent(query));
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Não foi possível realizar a pesquisa.");
    if (!data.items.length) {
      radarStatus.textContent = 'Não encontramos matérias sobre "' + query + '" nos feeds consultados. Tente outro termo ou uma expressão mais específica.';
      return;
    }
    radarStatus.textContent = data.items.length + ' publicações encontradas sobre "' + query + '". Resultados mais recentes e relevantes aparecem primeiro.' + (data.failedFeeds ? " " + data.failedFeeds + " feed(s) não responderam." : "");
    const groups = new Map();
    data.items.forEach(item => {
      const date = new Date(item.publishedAt);
      const label = new Intl.DateTimeFormat("pt-BR",{month:"long",year:"numeric"}).format(date);
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(item);
    });
    radarResults.innerHTML = [...groups.entries()].map(([period,items]) =>
      '<section class="radar-period"><header><h3>' + escapeHtml(period) + '</h3><span>' + items.length + (items.length === 1 ? ' MATÉRIA' : ' MATÉRIAS') + '</span></header>' +
      items.map(item => '<article class="radar-card"><div class="news-meta"><span class="category">' + escapeHtml(item.category) + '</span><span>' + escapeHtml(item.source) + '</span><span>' + formatDate(item.publishedAt) + '</span></div><h3>' + escapeHtml(item.title) + '</h3>' + (item.description ? '<p>' + escapeHtml(item.description) + '</p>' : '') + '<a href="' + escapeHtml(item.link) + '" target="_blank" rel="noopener noreferrer">Ler no veículo original ↗</a></article>').join("") + '</section>'
    ).join("");
  } catch (error) {
    radarStatus.textContent = error.message + " Tente novamente em instantes.";
  } finally {
    radarButton.disabled = false;
    radarButton.innerHTML = 'PESQUISAR NOTÍCIAS <span>→</span>';
  }
});


// Alternância entre áreas independentes do portal
const viewLinks = document.querySelectorAll(".main-nav [data-view]");
const pageViews = document.querySelectorAll(".page-view");
function activateView(name, updateHash = true) {
  pageViews.forEach(view => view.classList.toggle("active", view.id === "view-" + name));
  viewLinks.forEach(link => link.classList.toggle("active", link.dataset.view === name));
  if (updateHash) history.replaceState(null, "", "#" + (name === "inicio" ? "inicio" : name));
  window.scrollTo({ top: 0, behavior: "smooth" });
}
viewLinks.forEach(link => link.addEventListener("click", event => { event.preventDefault(); activateView(link.dataset.view); }));
const initialView = location.hash.replace("#", "");
activateView(["radar","pergunte-noticia","conhecimento","fontes"].includes(initialView) ? initialView : "inicio", false);
