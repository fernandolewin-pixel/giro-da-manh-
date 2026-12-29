const MODEL = "@cf/google/gemma-4-26b-a4b-it";

function decode(value = "") {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}
function tag(block, name) {
  const match = block.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)<\\/" + name + ">", "i"));
  return match ? decode(match[1]) : "";
}
function cleanGeneratedText(value = "") {
  let text = String(value);
  // Remove canais internos que alguns modelos podem devolver junto do texto.
  const finalMarker = text.lastIndexOf("<|channel|>final");
  if (finalMarker >= 0) text = text.slice(finalMarker + "<|channel|>final".length);
  text = text.replace(/<\|(?:channel|.*?\|)>/g, " ");
  text = text.replace(/<\|[^>]*\|>/g, " ");
  text = text.replace(/^(?:thought|analysis|final)\s*/i, "");
  text = text.replace(/```(?:markdown|md|text)?/gi, "");
  text = text.replace(/\\r\\n|\\n|\\r/g, "\n").replace(/\\n/g, "\n");
  text = text.replace(/^\s*Responder\s*[—:-]?\s*/i, "");
  text = text.split("\n").map(line => line.trim()).join("\n");
  text = text.replace(/\n{3,}/g, "\n\n").trim();

  // Corta repetições literais de blocos longos geradas por engano.
  const lines = text.split("\n");
  const kept = [];
  for (const line of lines) {
    const normalized = line.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (normalized && kept.slice(-8).some(old =>
      old.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() === normalized
    )) continue;
    kept.push(line);
  }
  return kept.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
function parseFeed(xml) {
  return (xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) || []).map(block => {
    const title = tag(block, "title");
    const link = tag(block, "link");
    const description = tag(block, "description");
    const date = tag(block, "pubDate");
    return title && /^https?:\/\//i.test(link) ? { title, link, description: description.slice(0, 450), date } : null;
  }).filter(Boolean).slice(0, 6);
}
async function searchNews(query) {
  const url = "https://news.google.com/rss/search?q=" + encodeURIComponent(query) + "&hl=pt-BR&gl=BR&ceid=BR:pt-419";
  const response = await fetch(url, {
    signal: AbortSignal.timeout(7000),
    headers: { "User-Agent": "Mozilla/5.0 (compatible; Observatorio360/1.0)", "Accept": "application/rss+xml, application/xml, text/xml" }
  });
  if (!response.ok) throw new Error("Busca de notícias indisponível");
  return parseFeed(await response.text());
}
export async function onRequestPost({ request, env }) {
  try {
    const ai = env.AI || env.IA;
    if (!ai || typeof ai.run !== "function") {
      return Response.json({ error: "A conexão com a IA ainda não foi ativada no Cloudflare. Falta configurar o vínculo de IA chamado AI." }, { status: 503 });
    }
    const body = await request.json();
    const mode = body.mode === "news" ? "news" : body.mode === "knowledge" ? "knowledge" : "";
    const question = String(body.question || "").trim().slice(0, 1200);
    const reference = String(body.reference || "").trim().slice(0, 500);
    const source = String(body.source || "").trim().slice(0, 100);
    const topic = String(body.topic || "Geral").trim().slice(0, 80);
    if (!mode || question.length < 3) return Response.json({ error: "Escreva uma pergunta com pelo menos três caracteres." }, { status: 400 });

    let articles = [];
    let searchWarning = "";
    if (mode === "news") {
      const query = (reference || question).slice(0, 180);
      try { articles = await searchNews(query); }
      catch { searchWarning = "A busca externa não respondeu. A análise abaixo não deve ser tratada como verificação de notícias recentes."; }
    }
    const sourcesText = articles.length ? articles.map((item, index) =>
      (index + 1) + ". " + item.title + "\nResumo do feed: " + item.description + "\nData: " + item.date + "\nLink: " + item.link
    ).join("\n\n") : "Nenhuma matéria externa foi recuperada.";

    const simplicityRule = "REGRA OBRIGATÓRIA EM TODAS AS RESPOSTAS: EXPLIQUE DE MANEIRA SIMPLES PARA QUEM NÃO SABE NADA SOBRE O ASSUNTO. Não presuma conhecimento prévio. Explique termos técnicos na primeira vez em que aparecerem, com palavras comuns e exemplos claros. Escreva em português brasileiro natural. A resposta deve ser didática, completa, organizada e fácil de ler. Use Markdown simples: um único título principal iniciado por #; subtítulos iniciados por ##; destaque em negrito com **negrito** os nomes, conceitos, datas, números e ideias realmente importantes. Faça parágrafos curtos, com uma ideia por parágrafo. Não escreva os símbolos de Markdown literalmente fora da formatação. Não inclua raciocínio interno, tokens, instruções ou comentários sobre como a resposta foi gerada. Não repita título, introdução, parágrafos ou conclusão.";
    const system = simplicityRule + (mode === "news"
      ? " Você é o jornalista explicador do OBSERVATÓRIO 360. Analise a pergunta usando somente os resultados de busca fornecidos como evidências limitadas. Nunca afirme que leu o artigo integral. Não invente fatos, datas, citações ou fontes. Diferencie fatos confirmados, alegações e análises. Se os resultados forem insuficientes, informe isso claramente. Estruture a resposta com: título; uma abertura direta de 2 a 3 frases; subtítulos sobre o que aconteceu, contexto e consequências; e uma conclusão curta. Seja objetivo, mas explique o assunto para iniciantes. Inclua fontes somente com os links recebidos."
      : " Você é um professor da Central de Conhecimento do OBSERVATÓRIO 360. Ensine o assunto a uma pessoa que está tendo o primeiro contato com ele. Seja completo sem ser prolixo: normalmente 450 a 600 palavras, conforme a complexidade. Estruture a resposta com: título; introdução que responda diretamente à pergunta; 3 a 5 seções com subtítulos em ordem lógica; exemplos simples quando ajudarem; e uma conclusão que explique o que o leitor deve guardar. Em temas históricos, explique o contexto, os acontecimentos em sequência, os personagens e as consequências. Em temas econômicos, explique como funciona e dê exemplos cotidianos. Não invente referências.");
    const prompt = "ASSUNTO: " + topic +
      (mode === "news" ? "\\nREFERÊNCIA INFORMADA: " + (reference || "Não informada") + "\\nVEÍCULO INFORMADO: " + (source || "Não informado") + "\\nRESULTADOS DE BUSCA (trechos, não artigos integrais):\\n" + sourcesText + "\\nAVISO: " + searchWarning : "") +
      "\\n\\nPERGUNTA DO USUÁRIO: " + question +
      "\\n\\nFORMATO OBRIGATÓRIO: Markdown válido. Comece com um único título usando #. Use ## para cada seção. Use **negrito** para destacar as informações centrais. Nunca escreva ### ou ** como caracteres soltos; use-os somente como formatação. Não repita títulos ou trechos. Entregue apenas a resposta final.";
    const result = await ai.run(MODEL, {
      messages: [
        { role: "system", content: system + " Responda apenas com o conteúdo final destinado ao leitor." },
        { role: "user", content: prompt }
      ],
      max_completion_tokens: 2600,
      temperature: 0.2,
      frequency_penalty: 0.35,
      chat_template_kwargs: { enable_thinking: false, clear_thinking: true }
    });
    const answer = typeof result === "string" ? result :
      result?.choices?.[0]?.message?.content ||
      result?.choices?.[0]?.text ||
      result?.response ||
      result?.output_text ||
      result?.output ||
      result?.result?.choices?.[0]?.message?.content ||
      result?.result?.response ||
      "";
    const cleanAnswer = cleanGeneratedText(answer);
    if (!cleanAnswer || cleanAnswer.length < 30) throw new Error("A IA não retornou texto suficiente. Tente novamente em alguns instantes.");
    return Response.json({ answer: cleanAnswer, sources: articles.map(({ title, link, date }) => ({ title, link, date })), warning: searchWarning, model: MODEL }, {
      headers: { "Cache-Control": "no-store" }
    });
  } catch (error) {
    return Response.json({ error: "Não foi possível responder agora. " + (error?.message || "Tente novamente.") }, { status: 500 });
  }
}
// Ativar vínculo da inteligência artificial
