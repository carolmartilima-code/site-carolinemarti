// =====================================================================
// metricas.js: manda para o painel o que acontece no portfólio.
//   - visitas (de onde vieram, celular ou computador)
//   - cliques nos botões do WhatsApp
//   - vídeos abertos e quanto foi assistido (25%, 50%, 75%, 100%)
//   - leads dos formulários (window.pmLead, chamado pelo index.html; é o que
//     confirma o envio do formulário: os pedidos ficam na aba Portfólio do painel)
//   - links personalizados por marca: ?m=nome-da-marca
// Visitantes são anônimos: só um número aleatório guardado no navegador.
// Só conta no site no ar (carolinemarti.com.br). Para não contar as suas
// próprias visitas, abra uma vez o portfólio com ?eu=1 no fim do endereço
// em cada navegador/celular que você usa (?eu=0 volta a contar).
// =====================================================================
(() => {
  "use strict";
  const URL_BANCO = "https://wwenyjdzmblfzkztjkut.supabase.co";
  // chave PÚBLICA (anon): só consegue chamar as duas funções de gravação
  const CHAVE = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind3ZW55amR6bWJsZnprenRqa3V0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY3NTE1MDQsImV4cCI6MjExMjMyNzUwNH0.oQ5BLYa77LyXLagZ9EmknUt8IohFemgXxN5919el6j0";

  const params = new URLSearchParams(location.search);
  const guarda = {
    get: (k, s = localStorage) => { try { return s.getItem(k); } catch (_) { return null; } },
    set: (k, v, s = localStorage) => { try { s.setItem(k, v); } catch (_) {} },
    del: (k, s = localStorage) => { try { s.removeItem(k); } catch (_) {} },
  };

  if (params.get("eu") === "1") guarda.set("pm_eu", "1");
  if (params.get("eu") === "0") guarda.del("pm_eu");

  const noAr = /(^|\.)carolinemarti\.com\.br$/.test(location.hostname) || params.has("pm-teste");
  const ativo = noAr && guarda.get("pm_eu") !== "1";

  const id = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/-/g, "").slice(0, 24);
  let visitante = guarda.get("pm_vis");
  if (!visitante) { visitante = id(); guarda.set("pm_vis", visitante); }
  let sessao = guarda.get("pm_sessao", sessionStorage);
  if (!sessao) { sessao = id(); guarda.set("pm_sessao", sessao, sessionStorage); }

  // link personalizado: ?m=marca fica lembrado por 60 dias neste navegador
  const limpa = (s) => String(s || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  if (params.get("m")) guarda.set("pm_marca", JSON.stringify({ v: limpa(params.get("m")), t: Date.now() }));
  let marca = null;
  try {
    const m = JSON.parse(guarda.get("pm_marca") || "null");
    if (m && m.v && Date.now() - m.t < 60 * 864e5) marca = m.v;
  } catch (_) {}

  const idioma = () => (document.documentElement.lang || "pt").slice(0, 2);
  const dispositivo = matchMedia("(pointer: coarse)").matches || innerWidth < 768 ? "celular" : "computador";
  const secaoDe = (el) => (el && el.closest && el.closest("section[id]") ? el.closest("section[id]").id : null);

  function origem() {
    const utm = params.get("utm_source");
    if (utm) return utm.slice(0, 120);
    try {
      const r = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, "") : "";
      if (!r || r === location.hostname.replace(/^www\./, "")) return "direto";
      return r;
    } catch (_) { return "direto"; }
  }

  // devolve true quando o banco confirmou. Leads gravam sempre no site no ar
  // (mesmo com ?eu=1); os outros eventos respeitam o ?eu=1.
  function chama(funcao, corpo, sempre) {
    if (!(sempre ? noAr : ativo)) return Promise.resolve(false);
    try {
      return fetch(URL_BANCO + "/rest/v1/rpc/" + funcao, {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json", apikey: CHAVE, Authorization: "Bearer " + CHAVE },
        body: JSON.stringify(corpo),
      }).then((r) => r.ok).catch(() => false);
    } catch (_) { return Promise.resolve(false); }
  }

  function evento(tipo, extra = {}) {
    return chama("portfolio_evento", {
      p_tipo: tipo, p_visitante: visitante, p_sessao: sessao, p_marca: marca,
      p_alvo: extra.alvo || null, p_valor: extra.valor ?? null, p_secao: extra.secao || null,
      p_origem: extra.origem || null, p_dispositivo: dispositivo, p_idioma: idioma(),
    });
  }

  // lead dos formulários (o index.html chama antes de mandar o e-mail)
  window.pmLead = (d) => chama("portfolio_novo_lead", {
    p_tipo: d.tipo, p_nome: d.nome, p_marca: d.marca || null, p_whatsapp: d.whatsapp || null,
    p_email: d.email || null, p_mensagem: d.mensagem || null, p_visitante: visitante,
    p_marca_link: marca, p_idioma: idioma(),
  }, true);

  // 1. visita
  evento("visita", { origem: origem() });

  // 2. cliques no WhatsApp (qualquer link wa.me, inclusive os criados depois)
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href*="wa.me"]');
    if (!a) return;
    const texto = (a.textContent || a.getAttribute("aria-label") || "WhatsApp").replace(/\s+/g, " ").trim().slice(0, 80) || "WhatsApp";
    evento("whatsapp", { alvo: texto, secao: secaoDe(a) });
  }, true);

  // 3. vídeos: abertura e quanto foi assistido
  let videoAtual = null;
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href*="youtube.com/shorts/"], a[href$=".mp4"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const nome = a.querySelector(".nome"), formato = a.querySelector(".formato");
    const titulo = nome ? (formato ? formato.textContent.trim() + " · " : "") + nome.textContent.trim()
      : "Vídeo " + (a.dataset.marca || "destaque");
    videoAtual = { titulo: titulo.slice(0, 200), secao: secaoDe(a) };
    evento("video", { alvo: videoAtual.titulo, secao: videoAtual.secao });
  }, true);

  const tela = document.querySelector("#player .player-tela");
  if (tela && "MutationObserver" in window) {
    new MutationObserver(() => {
      const v = tela.querySelector("video");
      if (!v || v.dataset.pm || !videoAtual) return;
      v.dataset.pm = "1";
      const info = videoAtual, marcados = new Set();
      const anota = (p) => { if (marcados.has(p)) return; marcados.add(p); evento("video_progresso", { alvo: info.titulo, valor: p, secao: info.secao }); };
      v.addEventListener("timeupdate", () => {
        if (!v.duration) return;
        const pct = (v.currentTime / v.duration) * 100;
        [25, 50, 75].forEach((p) => { if (pct >= p) anota(p); });
        if (pct >= 97) anota(100);
      });
      v.addEventListener("ended", () => anota(100));
    }).observe(tela, { childList: true });
  }
})();
