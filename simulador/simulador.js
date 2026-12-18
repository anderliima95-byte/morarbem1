/* Morar Bem 1 · Simulador de pagamento.
   À esquerda, a maquete 3D do site embutida (maquete/?embed=1), sincronizada com a unidade escolhida.
   Regras de pagamento em CFG (conferir com a construtora antes de mudar). */

const CFG = {
  // mesma planilha de leads da página inicial (Google Apps Script, termina em /exec)
  sheetsUrl: "https://script.google.com/macros/s/AKfycbz6QCwFMSySu6e3Q2QMZLMACFsKaD9Zh1wv74XlNm7IPYgutKZd_XeruWvqArvl0CU0Uw/exec",
  whatsapp: "5593981307082",
  tz: -3,
  sinalMin: 10000,          // sinal mínimo nas duas modalidades
  entradaMinPct: 0.20,      // banco: entrada total mínima (% do valor de tabela)
  mesesPosEntrega: 10,      // direto: parcelas até 10 meses após a entrega
  desconto: { banco: true, direto: true },
  vaga: { preco: 40000, m2: 13.5 },   // vaga de garagem avulsa (tabela da 3A); só para unidades sem garagem inclusa. O desconto do sinal vale só sobre a unidade   // desconto progressivo: faixa definida pelo SINAL pago no ato (não pela entrada total)
};
const tierOf = v => v <= 20000 ? 0 : v <= 40000 ? 1 : v <= 60000 ? 2 : v <= 80000 ? 3 : v <= 100000 ? 4 : 5;

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
const brl = n => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0, minimumFractionDigits: 0 });
const brl2 = n => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const m2 = n => n.toFixed(2).replace(".", ",") + " m²";
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const mesAno = (y, m) => `${MESES[m].slice(0, 3)}/${y}`;
const dataBR = (y, m, d) => `${String(d).padStart(2, "0")}/${String(m + 1).padStart(2, "0")}/${y}`;

/* ---------- Dados: posições + tabela viva ---------- */
const BASE = Object.fromEntries((window.UNIDADES || []).map(u => [u.u, u]));
const UNITS = (window.UNIDADES_MAQUETE || []).map(m => {
  const b = BASE[m.u] || {};
  return { ...m, m2: m.m2Planta ?? m.m2, preco: b.p ?? m.preco, vendida: b.v != null ? !!b.v : m.vendida, m2Garagem: b.g ?? m.m2Garagem };
});
const entregaDe = u => {
  const [mes, ano] = (u.entrega || "").toLowerCase().split("/");
  const mi = MESES.indexOf(mes); const y = +ano;
  return mi >= 0 && y ? { y, m: mi } : { y: u.etapa === 2 ? 2029 : 2028, m: 2 };
};
const tipoDe = u => u.u[0] === "E" ? "Estúdio" : "Apartamento 2 quartos";
// vaga avulsa: só aparece para quem não tem garagem inclusa (estúdios)
const semGaragem = u => !!u && !u.m2Garagem;
const vagaV = () => S.vaga && semGaragem(S.u) ? CFG.vaga.preco : 0;
const total = () => S.u.preco + vagaV();

// ordem física das unidades em cada andar: chega da maquete (posição ao longo do bloco); até lá, pelo código
let POS = {};
const ORDER = () => UNITS.slice().sort((a, b) => a.bloco.localeCompare(b.bloco) || a.andar - b.andar || ((POS[a.u] ?? 999) - (POS[b.u] ?? 999)) || a.u.localeCompare(b.u));

/* =====================================================================
   Maquete embutida: escolha sincronizada nos dois sentidos
   ===================================================================== */
const frame = $("#maq");
let maqReady = false;
const toMaq = u => { if (maqReady && u) try { frame.contentWindow.postMessage({ type: "mb1:select", u: u.u }, location.origin); } catch (e) {} };
addEventListener("message", e => {
  if (e.origin !== location.origin || !e.data) return;
  if (e.data.type === "mb1:ready") {
    maqReady = true; $("#maqLoad").classList.add("off"); toMaq(S.u);
    if (Array.isArray(e.data.order)) { POS = Object.fromEntries(e.data.order.map((c, i) => [c, i])); renderMirror(); }
  }
  if (e.data.type === "mb1:select") { const u = UNITS.find(x => x.u === e.data.u); if (u && u !== S.u && !u.vendida) choose(u, true, false); }
});
function show3D(u) {
  $("#sTitle").innerHTML = `Bloco ${u.bloco} · <em>${u.andar}º andar</em>`;
  if (!frame.getAttribute("src")) frame.src = `../maquete/index.html?embed=1&unidade=${u.u}`;
  else toMaq(u);
}

/* =====================================================================
   Simulação
   ===================================================================== */
const S = { u: null, modo: "banco", ent: 0, sin: CFG.sinalMin, dia: 10, entPct: CFG.entradaMinPct, vaga: false };
const today = (() => { const d = new Date(Date.now() + CFG.tz * 3600e3); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() }; })();
const addM = (y, m, k) => { const t = y * 12 + m + k; return { y: Math.floor(t / 12), m: t % 12 }; };

function calc() {
  const u = S.u, pu = u.preco, vg = vagaV(), p = pu + vg, ent = entregaDe(u);
  const ate = S.modo === "banco" ? ent : addM(ent.y, ent.m, CFG.mesesPosEntrega);
  const n = Math.max(1, (ate.y * 12 + ate.m) - (today.y * 12 + today.m));
  const tier = CFG.desconto[S.modo] ? tierOf(S.sin) : 0; // quanto maior o sinal, maior o desconto
  const fin = Math.round((pu * (1 - tier / 100) + vg) * 100) / 100;
  const parcelado = S.modo === "banco" ? Math.max(0, Math.min(S.ent, fin) - S.sin) : Math.max(0, fin - S.sin);
  const nParc = parcelado > 0 ? n : 0;
  const parc = nParc ? Math.floor(parcelado / nParc * 100) / 100 : 0;
  const ult = nParc ? Math.round((parcelado - parc * (nParc - 1)) * 100) / 100 : 0;
  const rows = []; for (let k = 1; k <= nParc; k++) { const d = addM(today.y, today.m, k); rows.push({ k, y: d.y, m: d.m, v: k === nParc ? ult : parc }); }
  const saldoBanco = S.modo === "banco" ? Math.max(0, fin - S.ent) : 0;
  return { p, pu, vg, tier, save: p - fin, fin, n: nParc, parc, ult, rows, saldoBanco, ent, ate, parcelado };
}

const tw = (el, to, fmt) => {
  const from = +el.dataset.v || 0; el.dataset.v = to;
  if (reduce || !from) { el.textContent = fmt(to); return; }
  const t0 = performance.now(); const step = t => { const k = Math.min(1, (t - t0) / 450); el.textContent = fmt(from + (to - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step);
};
const setP = r => r.style.setProperty("--p", ((r.value - r.min) / Math.max(1, r.max - r.min) * 100) + "%");

function setupRanges(keep = true) {
  const p = total(), rE = $("#rEnt"), rS = $("#rSin");
  $("#rgEnt").style.display = S.modo === "banco" ? "" : "none";
  // faixas de desconto acompanham o controle que define o desconto (entrada no banco, sinal no direto)
  $("#rSin").parentElement.append($("#tiers")); // faixas de desconto ficam sob o sinal
  if (S.modo === "banco") {
    // entrada mínima = 20% exatos do valor de tabela (ex.: E350 R$ 186.213,05 → R$ 37.242,61)
    const min = Math.round(p * CFG.entradaMinPct * 100) / 100, max = p;
    rE.min = min; rE.max = max; rE.step = "0.01";
    S.ent = keep ? snapEnt(p * S.entPct, min, max) : min; rE.value = S.ent;
    $("#lEnt0").textContent = `mín. 20% · ${brl2(min)}`; $("#lEnt1").textContent = brl(max);
    rS.min = CFG.sinalMin; rS.max = Math.max(CFG.sinalMin, S.ent);
  } else {
    rS.min = CFG.sinalMin; rS.max = Math.floor(p / 1000) * 1000;
  }
  S.sin = clamp(S.sin, +rS.min, +rS.max); rS.value = S.sin; $("#lSin1").textContent = brl(+rS.max);
}

function render() {
  const u = S.u, r = calc(), banco = S.modo === "banco";
  setP($("#rEnt")); setP($("#rSin"));
  $("#oEnt").innerHTML = `${S.ent % 1 ? brl2(S.ent) : brl(S.ent)}<small>${(S.ent / r.p * 100).toFixed(S.ent % 500 ? 1 : 0).replace(".", ",")}%</small>`;
  $("#oSin").innerHTML = brl(S.sin);
  $$("#tiers span").forEach((s, i) => s.classList.toggle("on", i === r.tier));
  const first = r.rows[0], last = r.rows[r.rows.length - 1];
  const ent = r.ent, chave = mesAno(ent.y, ent.m);
  // destaque
  $("#hLbl").textContent = banco ? "Parcela mensal durante a obra" : "Parcela mensal direto conosco";
  if (r.n) {
    tw($("#hVal"), r.parc, v => brl2(v)); $("#hVal").insertAdjacentHTML("beforeend", "");
    $("#hSub").textContent = `${r.n} parcelas sem juros, de ${mesAno(first.y, first.m)} a ${mesAno(last.y, last.m)}${banco ? `, até a entrega das chaves (${chave})` : ` (10 meses após a entrega)`}.`;
  } else { $("#hVal").dataset.v = 0; $("#hVal").textContent = "Sem parcelas"; $("#hSub").textContent = banco ? "Toda a entrada é paga no sinal." : "Pagamento à vista no sinal."; }
  // números
  const pct = v => (v / r.p * 100).toFixed(0) + "%";
  const vagaRow = r.vg ? [["Vaga de garagem avulsa", "+ " + brl2(r.vg)]] : [];
  $("#out").innerHTML = (banco ? [
    ["Valor de tabela", brl2(r.pu)], ...vagaRow, [r.tier ? `Desconto de ${r.tier}%` : "Desconto", r.tier ? "− " + brl2(r.save) : "0% · com sinal de R$ 21 mil, 1%", "save"],
    ["Valor com desconto", brl2(r.fin)], ["Entrada total", `${brl2(S.ent)} · ${pct(S.ent)}`],
    ["Sinal no ato", brl(S.sin)], ["Parcelas na obra", r.n ? `${r.n} × ${brl2(r.parc)}` : "—"],
    ["Saldo para financiar pela Caixa", brl2(r.saldoBanco), "wide hl"],
  ] : [
    ["Valor de tabela", brl2(r.pu)], ...vagaRow, [r.tier ? `Desconto de ${r.tier}%` : "Desconto", r.tier ? "− " + brl2(r.save) : "0% · com sinal de R$ 21 mil, 1%", "save"],
    ["Valor com desconto", brl2(r.fin)], ["Sinal no ato", `${brl(S.sin)} · ${pct(S.sin)}`],
    ["Parcelas", r.n ? `${r.n} × ${brl2(r.parc)}` : "—"], ["Última parcela", last ? `${dataBR(last.y, last.m, S.dia)}` : "—"],
    ["Saldo parcelado", brl2(r.parcelado), "wide hl"],
  ]).map(([k, v, c]) => `<div class="${(c || "").replace("hl", "")}"><small>${k}</small><b>${v}</b></div>`).join("");
  // linha do tempo
  const nObra = Math.max(0, (ent.y * 12 + ent.m) - (today.y * 12 + today.m));
  const nPos = banco ? 0 : Math.max(0, r.n - nObra);
  const seg = banco
    ? [["tl-s", 2, "Sinal no ato", brl(S.sin)], ["tl-o", Math.max(1, nObra), `${r.n || 0} parcelas na obra`, r.n ? brl2(r.parc) + "/mês" : "—"], ["tl-b", 9, "Financiamento Caixa", brl(r.saldoBanco) + " a partir da entrega"]]
    : [["tl-s", 2, "Sinal no ato", brl(S.sin)], ["tl-o", Math.max(1, nObra), `${Math.min(r.n, nObra)} parcelas na obra`, brl2(r.parc) + "/mês"], ["tl-p", Math.max(1, nPos), `${nPos} parcelas após a entrega`, `até ${r.ate ? mesAno(r.ate.y, r.ate.m) : ""}`]];
  $("#tl").innerHTML = `<div class="tl-bar">${seg.map(s => `<i class="${s[0]}" style="flex-grow:${s[1]}"></i>`).join("")}</div>
    <div class="tl-key"><span>Hoje · ${dataBR(today.y, today.m, today.d)}</span><span>🔑 Chaves · ${chave}</span></div>
    <div class="tl-leg">${seg.map(s => `<span><i class="${s[0]}"></i><span><b>${s[2]}</b>${s[3]}</span></span>`).join("")}</div>`;
  // tabela
  $("#tabSum").textContent = r.n ? `Ver as ${r.n} parcelas` : "Sem parcelas mensais";
  $("#tbody").innerHTML = `<tr class="key"><td>Sinal</td><td>no ato</td><td>${brl2(S.sin)}</td></tr>` + r.rows.map(x => `<tr class="${x.y === ent.y && x.m === ent.m ? "key" : ""}"><td>${x.k}ª</td><td>${dataBR(x.y, x.m, S.dia)}</td><td>${brl2(x.v)}</td></tr>`).join("") +
    (banco ? `<tr class="key"><td>Caixa</td><td>na entrega</td><td>${brl2(r.saldoBanco)}</td></tr>` : "");
  // ações
  const tipo = tipoDe(u);
  const wa = [`Olá, Anderson! Fiz a simulação do Morar Bem 1 no site:`,
    `• Unidade ${u.u} (${tipo}, Bloco ${u.bloco}, ${u.andar}º andar, ${m2(u.m2)})`,
    r.vg ? `• + Vaga de garagem avulsa (${String(CFG.vaga.m2).replace(".", ",")} m²): ${brl2(r.vg)}` : null,
    `• Forma: ${banco ? "financiamento bancário (Caixa)" : "parcelado direto conosco, sem banco"}`,
    `• Valor: ${brl2(r.fin)}${r.tier ? ` (com ${r.tier}% de desconto)` : ""}`,
    `• Sinal: ${brl2(S.sin)}`,
    banco ? `• Entrada total: ${brl2(S.ent)} (${pct(S.ent)})` : null,
    r.n ? `• ${r.n} parcelas de ${brl2(r.parc)} (vencimento dia ${S.dia})` : null,
    banco ? `• Saldo para financiar: ${brl2(r.saldoBanco)}` : null,
    `Quero seguir com essa unidade. Como fazemos?`].filter(Boolean).join("\n");
  S.waHref = `https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent(wa)}`;
  $("#aWa").href = S.waHref; $("#lWaGo").href = S.waHref;
  $("#aCaixa").style.display = banco ? "" : "none";
  S.last = r;
}

function renderUnit() {
  const u = S.u, est = u.u[0] === "E";
  $("#uInfo").innerHTML = `<div class="ucard">
    <div style="grid-column:1/-1;background:none;border:0;padding:0"><span class="tag ${est ? "est" : "apt"}">${est ? "ESTÚDIO" : "APARTAMENTO · 2 QUARTOS"}</span></div>
    <div><small>Área</small><b>${m2(u.m2)}</b></div><div><small>Andar</small><b>${u.andar}º · Bloco ${u.bloco}</b></div><div><small>Entrega</small><b>${mesAno(entregaDe(u).y, entregaDe(u).m)}</b></div>
    <div class="price"><small>Valor de tabela</small><b>${brl2(u.preco)}</b></div></div>
    ${u.vendida ? '<p class="soldnote">Esta unidade já foi vendida. Escolha outra disponível para simular.</p>'
      : semGaragem(u) ? `<button type="button" class="vaga ${S.vaga ? "on" : ""}" id="bVaga" aria-pressed="${S.vaga}">
          <span class="vsw" aria-hidden="true"><i></i></span>
          <span class="vtx"><b>${S.vaga ? "Vaga de garagem adicionada" : "Adicionar vaga de garagem"}</b><small>Vaga avulsa de ${String(CFG.vaga.m2).replace(".", ",")} m² · sujeita à disponibilidade</small></span>
          <span class="vpr">+ ${brl(CFG.vaga.preco)}</span></button>`
      : '<p class="vnote">Vaga de garagem inclusa nesta unidade.</p>'}`;
  const bv = $("#bVaga");
  if (bv) bv.onclick = () => { S.vaga = !S.vaga; renderUnit(); setupRanges(true); render(); };
  ["#stPay"].forEach(s => $(s).style.opacity = u.vendida ? .35 : 1);
  ["#aWa", "#aPdf"].forEach(s => $(s).setAttribute("aria-disabled", u.vendida ? "true" : "false"));
}

function choose(u, keep = true, sync = true) {
  S.u = u; mBlock = u.bloco;
  renderMirror(); renderUnit(); setupRanges(keep); render();
  if (sync) show3D(u); else $("#sTitle").innerHTML = `Bloco ${u.bloco} · <em>${u.andar}º andar</em>`;
  try { history.replaceState(null, "", `?unidade=${u.u}`); } catch (e) {}
  $("#toMaq").href = $("#toMaq2").href = `../maquete/?unidade=${u.u}`;
  $("#fab").href = `https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent(`Olá, Anderson! Estou no simulador do Morar Bem 1, olhando a unidade ${u.u} (Bloco ${u.bloco}, ${u.andar}º andar), e fiquei com uma dúvida.`)}`;
}

/* espelho por pavimento: bloco → andares → unidades (mesmo padrão da maquete) */
let mBlock = "A";
function renderMirror() {
  $("#btabs").innerHTML = "ABCDEFGH".split("").map(b => `<button type="button" role="tab" aria-selected="${b === mBlock}" class="${b === mBlock ? "on" : ""}" data-b="${b}">${b}</button>`).join("");
  const us = ORDER().filter(u => u.bloco === mBlock);
  let html = "";
  for (let f = 3; f >= 1; f--) {
    const row = us.filter(u => u.andar === f);
    if (row.length) html += `<div class="frow"><b>${f}º</b><div class="chips">${row.map(u => `<button type="button" class="chip ${u.vendida ? "so" : ""} ${S.u === u ? "sel" : ""}" data-u="${u.u}" ${u.vendida ? 'disabled aria-label="' + u.u + ' vendida"' : `aria-label="${u.u}, ${u.u[0] === "E" ? "estúdio" : "apartamento"}, ${brl(u.preco)}"`} title="${u.u} · ${u.vendida ? "vendida" : brl(u.preco)}">${u.u}</button>`).join("")}</div></div>`;
  }
  $("#mgrid").innerHTML = html;
  const e = entregaDe(us[0] || {}), livres = us.filter(u => !u.vendida).length;
  $("#mnote").innerHTML = `Bloco ${mBlock} · ${us[0]?.etapa || 1}ª etapa · entrega ${MESES[e.m]}/${e.y} · <b>${livres} de ${us.length} disponíveis</b>`;
}
$("#btabs").addEventListener("click", e => {
  const b = e.target.closest("[data-b]"); if (!b) return;
  mBlock = b.dataset.b; renderMirror();
  // a maquete já gira para o bloco escolhido, antes mesmo de escolher a unidade
  if (S.u && S.u.bloco === mBlock) { toMaq(S.u); $("#sTitle").innerHTML = `Bloco ${S.u.bloco} · <em>${S.u.andar}º andar</em>`; }
  else {
    if (maqReady) try { frame.contentWindow.postMessage({ type: "mb1:block", b: mBlock }, location.origin); } catch (err) {}
    $("#sTitle").innerHTML = `Bloco ${mBlock} · <em>escolha a unidade</em>`;
  }
});
$("#mgrid").addEventListener("click", e => { const c = e.target.closest("[data-u]"); if (!c || c.disabled) return; const u = UNITS.find(x => x.u === c.dataset.u); if (u) choose(u); });
$$(".mode").forEach(b => b.onclick = () => {
  S.modo = b.dataset.m; $$(".mode").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); });
  setupRanges(true); render();
});
// entrada: começa nos 20% exatos e depois anda de R$ 500 em R$ 500
function snapEnt(v, min, max) { return v <= min + 250 ? min : Math.min(max, Math.round(v / 500) * 500); }
$("#rEnt").oninput = e => { S.ent = snapEnt(+e.target.value, +e.target.min, +e.target.max); e.target.value = S.ent; S.entPct = S.ent / total(); const rS = $("#rSin"); rS.max = Math.max(CFG.sinalMin, S.ent); S.sin = clamp(S.sin, CFG.sinalMin, +rS.max); rS.value = S.sin; $("#lSin1").textContent = brl(+rS.max); render(); };
$("#rSin").oninput = e => { S.sin = +e.target.value; render(); };
$("#days").innerHTML = [5, 10, 15, 20, 25].map(d => `<button type="button" data-d="${d}" class="${d === S.dia ? "on" : ""}">dia ${d}</button>`).join("");
$("#days").onclick = e => { const b = e.target.closest("[data-d]"); if (!b) return; S.dia = +b.dataset.d; $$("#days button").forEach(x => x.classList.toggle("on", x === b)); render(); };

/* proposta em PDF (impressão do navegador) */
function printPdf() {
  const u = S.u, r = S.last, banco = S.modo === "banco";
  $("#print").innerHTML = `
    <div class="ph"><div class="who"><img src="../img/perfil.jpg" alt=""><div><b style="font-size:13pt">Anderson Lima</b><div style="font-size:9pt;color:#5d6676">Corretor de Imóveis · CRECI 13.950 · (93) 98130-7082</div></div></div>
      <div style="text-align:right;font-size:9pt;color:#5d6676">Simulação de ${dataBR(today.y, today.m, today.d)}<br>Documento informativo</div></div>
    <h1>Morar Bem 1 · Proposta simulada</h1>
    <div style="color:#5d6676">${tipoDe(u)} ${u.u} · Bloco ${u.bloco} · ${u.andar}º andar · ${m2(u.m2)} · entrega ${mesAno(r.ent.y, r.ent.m)}</div>
    <h2>Condições</h2>
    <div class="grid">
      <div><small>Forma</small>${banco ? "Financiamento bancário" : "Parcelado direto conosco, sem banco"}</div>
      <div><small>Valor de tabela</small>${brl2(r.pu)}</div>
      ${r.vg ? `<div><small>Vaga de garagem avulsa</small>${brl2(r.vg)}</div>` : ""}
      <div><small>Desconto</small>${r.tier}% (${brl2(r.save)})</div>
      <div><small>Valor com desconto</small><b>${brl2(r.fin)}</b></div>
      <div><small>Sinal no ato</small>${brl2(S.sin)}</div>
      ${banco ? `<div><small>Entrada total</small>${brl2(S.ent)}</div>` : ""}
      <div><small>Parcelas</small>${r.n ? `${r.n} × ${brl2(r.parc)}` : "—"}</div>
      <div><small>Vencimento</small>dia ${S.dia}</div>
      <div><small>${banco ? "Saldo para a Caixa" : "Saldo parcelado"}</small><b>${brl2(banco ? r.saldoBanco : r.parcelado)}</b></div>
    </div>
    <h2>Calendário de parcelas</h2>
    <table><thead><tr><th>Parcela</th><th>Vencimento</th><th>Valor</th></tr></thead><tbody>${$("#tbody").innerHTML}</tbody></table>
    <p class="fine" style="margin-top:12px">${$(".fine").textContent}</p>`;
  window.print();
}

/* =====================================================================
   Contato: quem recebe a simulação entra na mesma planilha de leads
   ===================================================================== */
const qs = new URLSearchParams(location.search);
const digits = v => String(v || "").replace(/\D/g, "");
const store = { get: k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
let lead = store.get("mb1-lead");
// envia para a planilha; se a internet oscilar, a tela segue em até 6 s (o envio continua em segundo plano)
const enviar = async data => {
  if (!CFG.sheetsUrl) return;
  const req = fetch(CFG.sheetsUrl, { method: "POST", mode: "no-cors", keepalive: true, body: new URLSearchParams(data) }).catch(err => console.error(err));
  await Promise.race([req, new Promise(r => setTimeout(r, 6000))]);
};
// resumo da simulação: vai na coluna "Entrada disponível" (planilha atual) e em colunas próprias (script v5)
function resumo() {
  const u = S.u, r = S.last, banco = S.modo === "banco";
  const parc = r.n ? `${r.n}× ${brl2(r.parc)}` : "sem parcelas";
  const txt = banco
    ? `Simulador · ${u.u} · Banco · entrada ${brl(S.ent)} (sinal ${brl(S.sin)} + ${parc}) · saldo Caixa ${brl2(r.saldoBanco)}`
    : `Simulador · ${u.u} · Direto · sinal ${brl(S.sin)} + ${parc} · total ${brl2(r.fin)}`;
  return {
    entrada: txt, unidade: `${u.u} (${tipoDe(u)}, Bloco ${u.bloco}, ${u.andar}º andar)${r.vg ? " + vaga avulsa" : ""}`, modalidade: banco ? "Financiamento bancário" : "Parcelado direto conosco, sem banco",
    valor: brl2(r.fin) + (r.tier ? ` (${r.tier}% desc.)` : ""), sinal: brl2(S.sin), entrada_total: banco ? brl2(S.ent) : "",
    parcelas: r.n ? `${r.n} × ${brl2(r.parc)} (dia ${S.dia})` : "", saldo: brl2(banco ? r.saldoBanco : r.parcelado),
  };
}
const modal = $("#lead"), lf = $("#lf");
let intent = "wa", lastFocus = null;
const step = n => { $$("#lf .ls").forEach(x => x.classList.toggle("on", +x.dataset.s === n)); const f = $(`#lf .ls[data-s="${n}"] input:not([type=radio]):not([type=checkbox]), #lf .ls[data-s="${n}"] a, #lf .ls[data-s="${n}"] button`); f && setTimeout(() => f.focus({ preventScroll: true }), 60); };
function openLead(why, n = 1) {
  intent = why; lastFocus = document.activeElement;
  // quem já se identificou na entrada (acesso.js) não digita nome e WhatsApp de novo
  const ac = window.MB1Acesso && window.MB1Acesso.dados;
  if (ac && !lead) {
    if (!$("#lNome").value) $("#lNome").value = ac.nome || "";
    if (!$("#lWa").value) $("#lWa").value = ac.whatsapp || "";
    const ob = /investir/i.test(ac.objetivo || "") ? "Investir" : /morar/i.test(ac.objetivo || "") ? "Morar" : "";
    const r = ob && lf.querySelector(`input[name="objetivo"][value="${ob}"]`); if (r && !radio("objetivo")) r.checked = true;
  }
  $("#ldU").textContent = S.u.u; modal.hidden = false; document.body.style.overflow = "hidden"; document.body.classList.add("modal-open"); step(n);
}
function closeLead() { modal.hidden = true; document.body.style.overflow = ""; document.body.classList.remove("modal-open"); lastFocus && lastFocus.focus && lastFocus.focus(); }
$(".mx").onclick = closeLead;
modal.addEventListener("click", e => { if (e.target === modal) closeLead(); });
addEventListener("keydown", e => { if (e.key === "Escape" && !modal.hidden) closeLead(); });
const setErr = (k, m) => { const e = $(`#lf [data-err="${k}"]`); if (e) e.textContent = m || ""; };
const radio = n => (lf.querySelector(`input[name="${n}"]:checked`) || {}).value || "";
$("#lWa").addEventListener("input", e => {
  const d = digits(e.target.value).slice(0, 11);
  e.target.value = d.length > 6 ? `(${d.slice(0, 2)}) ${d.length === 11 ? d.slice(2, 7) + "-" + d.slice(7) : d.slice(2, 6) + "-" + d.slice(6)}` : d.length > 2 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : d;
});
$("#lCpf").addEventListener("input", e => { const d = digits(e.target.value).slice(0, 11); e.target.value = d.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2"); });
$("#lNasc").addEventListener("input", e => { const d = digits(e.target.value).slice(0, 8); e.target.value = d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; });
const cpfValido = c => { c = digits(c); if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false; for (const t of [9, 10]) { let s = 0; for (let i = 0; i < t; i++) s += +c[i] * (t + 1 - i); if (((s * 10) % 11) % 10 !== +c[t]) return false; } return true; };
const idadeDe = txt => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(txt); if (!m) return -1; const [d, mo, y] = [+m[1], +m[2], +m[3]], dt = new Date(y, mo - 1, d); if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return -1; const h = new Date(); let a = h.getFullYear() - y; if (h < new Date(h.getFullYear(), mo - 1, d)) a--; return a; };
function finalizar(caixa) {
  $("#lDoneN").textContent = (lead.nome || "").split(" ")[0];
  $("#lDoneT").textContent = caixa ? "Recebi a sua simulação e os seus dados. Já vou dar andamento na Caixa. Me chame no WhatsApp para acompanhar." : "Recebi a sua simulação. Me chame agora no WhatsApp e já deixamos a sua unidade encaminhada.";
  step(3);
}
lf.addEventListener("submit", async e => {
  e.preventDefault();
  if (lf.website.value) return; // robô
  const nome = $("#lNome").value.trim(), wa = digits($("#lWa").value), renda = radio("renda"), objetivo = radio("objetivo"), ok = $("#lConsent").checked;
  setErr("nome", nome.length >= 2 ? "" : "Digite seu nome."); $("#lNome").classList.toggle("bad", nome.length < 2);
  const wOk = wa.length === 10 || wa.length === 11; setErr("whatsapp", wOk ? "" : "Digite o WhatsApp com DDD, ex.: (93) 98130-7082."); $("#lWa").classList.toggle("bad", !wOk);
  setErr("renda", renda ? "" : "Escolha a faixa mais próxima. Não precisa ser exato.");
  setErr("objetivo", objetivo ? "" : "Escolha uma opção.");
  setErr("consent", ok ? "" : "Marque a autorização para eu poder te chamar.");
  if (!(nome.length >= 2 && wOk && renda && objetivo && ok)) return;
  const btn = $("#lSend"); btn.disabled = true; btn.textContent = "Enviando…";
  lead = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), nome, whatsapp: $("#lWa").value, renda, objetivo };
  await enviar({ ...lead, ...resumo(), utm_source: qs.get("utm_source") || "", utm_medium: qs.get("utm_medium") || "", utm_campaign: qs.get("utm_campaign") || "", pagina: location.href.split("?")[0] + `?unidade=${S.u.u}` });
  store.set("mb1-lead", lead);
  if (window.fbq) fbq("track", "Lead");
  if (window.gtag) gtag("event", "generate_lead");
  btn.disabled = false; btn.textContent = "Receber minha simulação";
  if (S.modo === "banco") step(2); else finalizar(false);
});
$("#lSkip").onclick = () => finalizar(false);
$("#lSend2").onclick = async () => {
  const cpf = $("#lCpf").value, nasc = $("#lNasc").value, idade = idadeDe(nasc), cOk = cpfValido(cpf), nOk = idade >= 18 && idade <= 100, aOk = $("#lConsent2").checked;
  setErr("cpf", cOk ? "" : "Confira o CPF: ele precisa ter 11 números válidos."); $("#lCpf").classList.toggle("bad", !cOk);
  setErr("nascimento", nOk ? "" : idade >= 0 && idade < 18 ? "Para financiar, o comprador precisa ter 18 anos ou mais." : "Confira a data de nascimento (dia/mês/ano)."); $("#lNasc").classList.toggle("bad", !nOk);
  setErr("consent2", aOk ? "" : "Marque a autorização para usarmos esses dados na simulação.");
  if (!(cOk && nOk && aOk)) return;
  const btn = $("#lSend2"); btn.disabled = true; btn.textContent = "Enviando…";
  await enviar({ acao: "complemento", id: lead.id, cpf, nascimento: nasc });
  if (window.fbq) fbq("track", "CompleteRegistration");
  btn.disabled = false; btn.textContent = "Enviar para a Caixa";
  finalizar(true);
};
$("#lPdf").onclick = () => { closeLead(); setTimeout(printPdf, 150); };
$("#lWaGo").addEventListener("click", () => setTimeout(closeLead, 300));
// botões da simulação: pedem o contato uma vez; depois seguem direto
$("#aWa").addEventListener("click", e => { if (S.u.vendida) return e.preventDefault(); if (!lead) { e.preventDefault(); openLead("wa"); } });
$("#aPdf").onclick = () => { if (S.u.vendida) return; lead ? printPdf() : openLead("pdf"); };
$("#aCaixa").onclick = () => openLead("caixa", lead ? 2 : 1);

/* início */
const deep = (qs.get("unidade") || "").toUpperCase();
const first = UNITS.find(u => u.u === deep) || ORDER().filter(u => !u.vendida).sort((a, b) => a.preco - b.preco)[0];
choose(first, false);
window.__sim = { S, calc, UNITS };
