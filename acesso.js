/* Morar Bem 1 · Identificação para acessar a maquete 3D e o simulador.
   - A página inicial continua livre. Maquete e simulador pedem nome, WhatsApp e objetivo na 1ª visita.
   - Quem se identifica em uma área entra na outra direto (mesmo navegador, mesmo aparelho).
   - Acesso livre por 24 h. Depois disso, se o navegador ainda lembrar da pessoa (até 30 dias),
     ela entra direto com "Que bom ver você de novo, Nome!" e o retorno é registrado na planilha.
   - Cada acesso vai para a aba "Acessos" da planilha (script v6). Em localhost nada é enviado.
   - Chave do corretor: abrir qualquer página com ?chave=CODIGO libera este navegador sem cadastro e sem
     registrar nada na planilha (vale até ?chave=sair). O código não fica escrito aqui, só a sua "impressão digital".
   Uso: <script src="../acesso.js" data-area="Maquete 3D"></script> logo depois de <body>. */
(() => {
  const AREA = (document.currentScript && document.currentScript.dataset.area) || "Site";
  const q = new URLSearchParams(location.search);
  if (q.has("embed")) return; // maquete dentro do simulador: quem está no simulador já se identificou

  /* ---------- chave do corretor (acesso livre neste navegador) ---------- */
  const ADM_KEY = "mb1-corretor", ADM_HASH = "2crm9wsj9py";
  const impressao = s => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); };
  let chaveMsg = "";
  if (q.has("chave")) {
    const c = (q.get("chave") || "").trim().toLowerCase();
    try {
      if (c === "sair") { localStorage.removeItem(ADM_KEY); chaveMsg = "sair"; }
      else if (impressao(c) === ADM_HASH) { localStorage.setItem(ADM_KEY, ADM_HASH); chaveMsg = "ok"; }
    } catch (e) {}
    q.delete("chave"); // tira a chave da barra de endereço
    try { history.replaceState(history.state, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash); } catch (e) {}
  }
  let corretorLivre = false; try { corretorLivre = localStorage.getItem(ADM_KEY) === ADM_HASH; } catch (e) {}

  const SHEETS_URL = "https://script.google.com/macros/s/AKfycbz6QCwFMSySu6e3Q2QMZLMACFsKaD9Zh1wv74XlNm7IPYgutKZd_XeruWvqArvl0CU0Uw/exec";
  const KEY = "mb1-acesso";
  const H = 3600e3, LIVRE = 24 * H, LEMBRA = 30 * 24 * H;
  const TESTE = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const now = Date.now();

  /* ---------- memória do navegador ---------- */
  const ler = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } };
  const gravar = d => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} };
  const apagar = () => { try { localStorage.removeItem(KEY); } catch (e) {} };

  /* ---------- de onde veio, em que aparelho ---------- */
  function origem() {
    if (q.get("utm_source")) return [q.get("utm_source"), q.get("utm_medium"), q.get("utm_campaign")].filter(Boolean).join(" / ");
    if (q.get("parceiro")) return "Parceiro: " + q.get("parceiro");
    const ua = navigator.userAgent;
    if (/Instagram/i.test(ua)) return "Instagram (navegador do app)";
    if (/FBAN|FBAV|FB_IAB/i.test(ua)) return "Facebook (navegador do app)";
    try {
      const r = document.referrer && new URL(document.referrer);
      if (r) {
        if (r.hostname === location.hostname) return /simulador/.test(r.pathname) ? "Veio do simulador" : /maquete/.test(r.pathname) ? "Veio da maquete" : "Veio da página inicial";
        if (/instagram/.test(r.hostname)) return "Instagram";
        if (/whatsapp|wa\.me/.test(r.hostname)) return "WhatsApp";
        if (/google\./.test(r.hostname)) return "Google";
        if (/facebook|fb\./.test(r.hostname)) return "Facebook";
        return r.hostname;
      }
    } catch (e) {}
    return "Link direto";
  }
  function aparelho() {
    const ua = navigator.userAgent;
    const tipo = /iPad|Tablet/i.test(ua) ? "Tablet" : /Mobi|Android|iPhone/i.test(ua) ? "Celular" : "Computador";
    const so = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iPhone" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Linux" : "";
    return so ? `${tipo} · ${so}` : tipo;
  }

  /* ---------- envio para a planilha ---------- */
  function registrar(tipo, d) {
    const dados = {
      acao: "acesso", tipo, area: AREA, nome: d.nome, whatsapp: d.whatsapp, objetivo: d.objetivo,
      creci: d.creci || "", atuacao: d.atuacao || "", origem: origem(), dispositivo: aparelho(),
      pagina: location.href.split("#")[0].slice(0, 280), visitante: d.id,
    };
    if (TESTE) { (window.__mb1Envios = window.__mb1Envios || []).push(dados); console.info("[acesso · teste, não enviado]", dados); return; }
    try { fetch(SHEETS_URL, { method: "POST", mode: "no-cors", keepalive: true, body: new URLSearchParams(dados) }).catch(() => {}); } catch (e) {}
  }

  const primeiro = n => String(n || "").trim().split(/\s+/)[0] || "";
  const api = window.MB1Acesso = { area: AREA, dados: null, sair() { apagar(); location.reload(); } };

  /* ---------- tela de identificação ---------- */
  const CSS = `
html.mb1-trava,html.mb1-trava body{overflow:hidden!important}
html.mb1-trava body>:not(#mb1-acesso):not(script){filter:blur(9px) saturate(.85) brightness(.8);pointer-events:none;user-select:none}
#mb1-acesso{--a-ink:#0c1626;--a-txt:#f4efe6;--a-mut:rgba(244,239,230,.64);--a-gold:#c9a46a;--a-gold2:#e3c995;--a-line:rgba(244,239,230,.14);--a-bad:#ff8f80;
  position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:16px;overflow-y:auto;
  background:radial-gradient(1100px 700px at 50% 0%,rgba(26,44,74,.55),rgba(8,13,23,.72));font-family:Manrope,system-ui,sans-serif;color:var(--a-txt);
  -webkit-font-smoothing:antialiased;animation:mb1In .45s ease both}
#mb1-acesso *{box-sizing:border-box}
#mb1-acesso .ac-card{position:relative;width:min(440px,100%);margin:auto;background:linear-gradient(180deg,rgba(20,32,54,.94),rgba(12,20,36,.96));border:1px solid var(--a-line);
  border-radius:24px;padding:24px 24px 18px;box-shadow:0 40px 90px -30px rgba(0,0,0,.85),inset 0 1px 0 rgba(255,255,255,.06);backdrop-filter:blur(14px);animation:mb1Up .55s .05s cubic-bezier(.2,.8,.2,1) both}
#mb1-acesso .ac-top{display:flex;align-items:center;gap:11px;margin-bottom:18px}
#mb1-acesso .ac-top img{width:44px;height:44px;border-radius:50%;object-fit:cover;border:1.5px solid var(--a-gold)}
#mb1-acesso .ac-top b{display:block;font-family:"Bricolage Grotesque",Manrope,sans-serif;font-weight:800;letter-spacing:-.02em;font-size:1rem;line-height:1.1}
#mb1-acesso .ac-top small{display:block;font-size:.74rem;color:var(--a-mut);margin-top:2px}
#mb1-acesso .ac-back{margin-left:auto;align-self:flex-start;font-size:.76rem;font-weight:700;color:var(--a-mut);text-decoration:none;padding:6px 2px;white-space:nowrap}
#mb1-acesso .ac-back:hover{color:var(--a-txt)}
#mb1-acesso .ac-eye{font-size:.7rem;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:var(--a-gold2)}
#mb1-acesso h2{font-family:"Bricolage Grotesque",Manrope,sans-serif;font-weight:800;letter-spacing:-.035em;font-size:clamp(1.55rem,5.4vw,1.9rem);line-height:1.04;margin:8px 0 8px}
#mb1-acesso h2 em{font-family:"Instrument Serif",Georgia,serif;font-weight:400;font-style:italic;color:var(--a-gold2);letter-spacing:-.01em}
#mb1-acesso .ac-sub{font-size:.9rem;line-height:1.45;color:var(--a-mut);margin:0 0 16px}
#mb1-acesso .ac-fld{display:block;margin-bottom:11px}
#mb1-acesso .ac-fld>span{display:block;font-size:.76rem;font-weight:700;color:var(--a-mut);margin:0 0 5px 2px}
#mb1-acesso .ac-inp{width:100%;font:inherit;font-size:1rem;color:var(--a-txt);background:rgba(255,255,255,.05);border:1px solid var(--a-line);border-radius:13px;padding:.8em .95em;outline:none;transition:border-color .2s,background .2s}
#mb1-acesso .ac-inp::placeholder{color:rgba(244,239,230,.34)}
#mb1-acesso .ac-inp:focus{border-color:var(--a-gold);background:rgba(255,255,255,.08)}
#mb1-acesso .ac-inp.bad{border-color:var(--a-bad)}
#mb1-acesso .ac-err{display:block;font-style:normal;font-size:.74rem;color:var(--a-bad);margin:4px 0 0 2px}
#mb1-acesso .ac-err:empty{display:none}
#mb1-acesso .ac-opts{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#mb1-acesso .ac-opt{position:relative;display:block;cursor:pointer}
#mb1-acesso .ac-opt input{position:absolute;opacity:0;pointer-events:none}
#mb1-acesso .ac-opt span{display:flex;align-items:center;justify-content:center;gap:7px;min-height:48px;padding:.6em .7em;text-align:center;font-weight:800;font-size:.9rem;line-height:1.15;border:1px solid var(--a-line);border-radius:13px;background:rgba(255,255,255,.04);transition:all .2s}
#mb1-acesso .ac-opt span i{font-style:normal;font-size:1.1rem}
#mb1-acesso .ac-opt input:checked+span{border-color:var(--a-gold);background:rgba(201,164,106,.16);color:var(--a-gold2);box-shadow:inset 0 0 0 1px var(--a-gold)}
#mb1-acesso .ac-opt input:focus-visible+span{outline:2px solid var(--a-gold2);outline-offset:2px}
#mb1-acesso .ac-btn{width:100%;margin-top:6px;font:inherit;font-weight:800;font-size:1rem;letter-spacing:-.01em;color:#1a1408;background:linear-gradient(180deg,#e3c995,#c9a46a);border:0;border-radius:14px;padding:.95em 1em;cursor:pointer;box-shadow:0 14px 30px -12px rgba(201,164,106,.8);transition:transform .2s,box-shadow .2s}
#mb1-acesso .ac-btn:hover{transform:translateY(-2px);box-shadow:0 18px 36px -12px rgba(201,164,106,.95)}
#mb1-acesso .ac-btn:disabled{opacity:.7;transform:none}
#mb1-acesso .ac-legal{font-size:.7rem;line-height:1.45;color:rgba(244,239,230,.48);margin:10px 2px 0;text-align:center}
#mb1-acesso .ac-foot{margin-top:14px;padding-top:12px;border-top:1px solid var(--a-line);text-align:center}
#mb1-acesso .ac-link{font:inherit;font-size:.8rem;font-weight:700;color:var(--a-mut);background:none;border:0;cursor:pointer;padding:4px;text-decoration:underline;text-decoration-color:rgba(201,164,106,.5);text-underline-offset:3px}
#mb1-acesso .ac-link:hover{color:var(--a-gold2)}
#mb1-acesso .ac-list{list-style:none;margin:0 0 16px;padding:0;display:grid;gap:8px}
#mb1-acesso .ac-list li{display:flex;gap:10px;align-items:flex-start;font-size:.88rem;line-height:1.35;color:var(--a-txt)}
#mb1-acesso .ac-list li i{flex:none;width:26px;height:26px;border-radius:8px;display:grid;place-items:center;font-style:normal;font-size:.85rem;background:rgba(201,164,106,.14);border:1px solid rgba(201,164,106,.35)}
#mb1-acesso .ac-list li small{display:block;color:var(--a-mut);font-size:.78rem}
#mb1-acesso .ac-view[hidden]{display:none}
#mb1-acesso .hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
#mb1-acesso.saindo{animation:mb1Out .35s ease both}
@keyframes mb1In{from{opacity:0}to{opacity:1}}
@keyframes mb1Out{to{opacity:0}}
@keyframes mb1Up{from{opacity:0;transform:translateY(18px) scale(.98)}to{opacity:1;transform:none}}
@media (max-width:480px){#mb1-acesso{padding:12px;place-items:end center}#mb1-acesso .ac-card{padding:20px 18px 14px;border-radius:22px}#mb1-acesso .ac-top{margin-bottom:14px}}
@media (max-height:700px){#mb1-acesso{place-items:start center}}
.mb1-ola{position:fixed;left:50%;top:calc(76px + env(safe-area-inset-top));z-index:2147483000;transform:translateX(-50%);display:flex;align-items:center;gap:12px;max-width:calc(100% - 24px);
  padding:10px 12px 10px 16px;border-radius:18px;background:rgba(14,24,42,.94);border:1px solid rgba(201,164,106,.45);color:#f4efe6;font:600 .9rem/1.2 Manrope,system-ui,sans-serif;
  box-shadow:0 18px 40px -14px rgba(0,0,0,.8);backdrop-filter:blur(10px);animation:mb1Ola 6.5s ease both}
.mb1-ola b{font-weight:800;color:#e3c995}
.mb1-ola button{font:inherit;font-size:.76rem;font-weight:700;color:rgba(244,239,230,.7);background:rgba(255,255,255,.06);border:1px solid rgba(244,239,230,.16);border-radius:999px;padding:.4em .8em;cursor:pointer;white-space:nowrap}
.mb1-ola button:hover{color:#fff}
.mb1-ola.longa{animation-duration:9s}
@keyframes mb1Ola{0%{opacity:0;transform:translate(-50%,-14px)}6%,90%{opacity:1;transform:translate(-50%,0)}100%{opacity:0;transform:translate(-50%,-10px);visibility:hidden}}
@media (prefers-reduced-motion:reduce){#mb1-acesso,#mb1-acesso .ac-card{animation:none}}`;

  function estilo() { if (document.getElementById("mb1-acesso-css")) return; const s = document.createElement("style"); s.id = "mb1-acesso-css"; s.textContent = CSS; document.head.appendChild(s); }

  // aviso de boas-vindas (retorno) ou de confirmação (corretor)
  function aviso(html, longa, comSair) {
    estilo();
    const mostrar = () => {
      const t = document.createElement("div"); t.className = "mb1-ola" + (longa ? " longa" : ""); t.setAttribute("role", "status");
      t.innerHTML = `<span>${html}</span>` + (comSair ? `<button type="button">Não é você?</button>` : "");
      document.body.appendChild(t);
      if (comSair) t.querySelector("button").onclick = () => api.sair();
      setTimeout(() => t.remove(), longa ? 9200 : 6700);
    };
    document.body ? mostrar() : addEventListener("DOMContentLoaded", mostrar);
  }
  function saudar(d) { aviso(`Que bom ver você de novo, <b>${esc(primeiro(d.nome))}</b>! 👋`, false, true); }
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

  /* ---------- decisão na chegada ---------- */
  if (corretorLivre) { // você: entra direto, nada vai para a planilha
    api.corretor = true;
    if (chaveMsg === "ok") aviso("🔑 <b>Acesso livre ativado</b> neste navegador. Nada será registrado na planilha.", true, false);
    return;
  }
  if (chaveMsg === "sair") aviso("Acesso livre desativado neste navegador.", false, false);

  let d = ler();
  if (d && (!d.nome || now - (d.ultimo || 0) > LEMBRA)) { apagar(); d = null; }
  if (d) {
    d.areas = d.areas || {};
    if (now - (d.liberado || 0) > LIVRE) {           // voltou depois de 24 h: entra direto e o retorno é registrado
      d.liberado = now; d.areas = { [AREA]: now }; registrar("Retorno", d); saudar(d);
    } else if (!d.areas[AREA] || now - d.areas[AREA] > LIVRE) { // já liberado; 1ª vez nesta área hoje
      d.areas[AREA] = now; registrar("Outra área", d);
    }
    d.ultimo = now; gravar(d); api.dados = d;
    return;
  }


  const TXT = /simulador/i.test(AREA)
    ? { eye: "Simulador · Morar Bem 1", h: "Simule a sua entrada <em>em minutos</em>" }
    : { eye: "Mapa 3D · Morar Bem 1", h: "Explore cada unidade <em>em 3D</em>" };
  const raiz = location.pathname.replace(/(simulador|maquete)\/?[^/]*$/, "");

  const HTML = `
<div class="ac-card">
  <div class="ac-top"><img src="${raiz}img/perfil.jpg" alt="Anderson Lima"><div><b>Anderson Lima</b><small>Corretor credenciado · CRECI 13.950</small></div>
    <a class="ac-back" href="${raiz}">‹ Página inicial</a></div>

  <form class="ac-view" data-v="cliente" novalidate>
    <div class="ac-eye">${TXT.eye}</div>
    <h2 id="ac-t">${TXT.h}</h2>
    <p class="ac-sub">Me conte rapidinho quem é você para liberar a maquete 3D e o simulador.</p>
    <label class="ac-fld"><span>Nome e sobrenome</span><input class="ac-inp" name="nome" autocomplete="name" placeholder="Como posso te chamar?" maxlength="80"><em class="ac-err" data-e="nome"></em></label>
    <label class="ac-fld"><span>WhatsApp com DDD</span><input class="ac-inp" name="whatsapp" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="(00) 00000-0000"><em class="ac-err" data-e="whatsapp"></em></label>
    <div class="ac-fld" role="radiogroup" aria-label="Seu objetivo"><span>Seu objetivo</span>
      <div class="ac-opts">
        <label class="ac-opt"><input type="radio" name="objetivo" value="Comprar para morar"><span><i>🏡</i>Comprar para morar</span></label>
        <label class="ac-opt"><input type="radio" name="objetivo" value="Investir"><span><i>📈</i>Investir</span></label>
      </div><em class="ac-err" data-e="objetivo"></em></div>
    <div class="hp" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div>
    <button class="ac-btn" type="submit">Liberar acesso</button>
    <p class="ac-legal">Ao continuar, você autoriza o corretor Anderson Lima a falar com você pelo WhatsApp sobre o Morar Bem 1. Seus dados não são compartilhados com terceiros.</p>
    <div class="ac-foot"><button class="ac-link" type="button" data-ir="corretor">Corretor(a)? Imagine este site com a sua foto.</button></div>
  </form>

  <form class="ac-view" data-v="corretor" hidden novalidate>
    <div class="ac-eye">Para corretores</div>
    <h2>Este site, com <em>o seu nome</em></h2>
    <ul class="ac-list">
      <li><i>🧊</i><div>Maquete 3D interativa<small>Seu cliente escolhe a unidade vendo o empreendimento.</small></div></li>
      <li><i>🧮</i><div>Simulador de entrada<small>Sinal, parcelas e desconto calculados na hora.</small></div></li>
      <li><i>📲</i><div>Contatos direto na sua planilha<small>Com a sua foto, o seu WhatsApp e o seu CRECI.</small></div></li>
    </ul>
    <label class="ac-fld"><span>Nome e sobrenome</span><input class="ac-inp" name="nome" autocomplete="name" maxlength="80"><em class="ac-err" data-e="nome"></em></label>
    <label class="ac-fld"><span>WhatsApp com DDD</span><input class="ac-inp" name="whatsapp" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="(00) 00000-0000"><em class="ac-err" data-e="whatsapp"></em></label>
    <label class="ac-fld"><span>CRECI</span><input class="ac-inp" name="creci" placeholder="Ex.: 12.345 / PA" maxlength="30"><em class="ac-err" data-e="creci"></em></label>
    <label class="ac-fld"><span>Cidade ou empreendimentos em que atua <small>(opcional)</small></span><input class="ac-inp" name="atuacao" maxlength="120"></label>
    <div class="hp" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div>
    <button class="ac-btn" type="submit">Quero um site assim</button>
    <p class="ac-legal">Você também libera a maquete e o simulador para conhecer tudo por dentro.</p>
    <div class="ac-foot"><button class="ac-link" type="button" data-ir="cliente">‹ Voltar</button></div>
  </form>
</div>`;

  estilo();
  document.documentElement.classList.add("mb1-trava");
  const box = document.createElement("div");
  box.id = "mb1-acesso"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "ac-t");
  box.innerHTML = HTML;
  (document.body || document.documentElement).appendChild(box);

  const toque = matchMedia("(pointer:coarse)").matches;
  const focar = v => { if (!toque) { const i = box.querySelector(`[data-v="${v}"] .ac-inp`); i && setTimeout(() => i.focus({ preventScroll: true }), 120); } };
  focar("cliente");
  box.querySelectorAll("[data-ir]").forEach(b => b.onclick = () => {
    const v = b.dataset.ir;
    box.querySelectorAll(".ac-view").forEach(f => f.hidden = f.dataset.v !== v);
    // leva o que já foi digitado para a outra tela
    const de = box.querySelector(`[data-v="${v === "cliente" ? "corretor" : "cliente"}"]`), para = box.querySelector(`[data-v="${v}"]`);
    ["nome", "whatsapp"].forEach(n => { if (!para[n].value && de[n].value) para[n].value = de[n].value; });
    box.scrollTop = 0; focar(v);
  });

  // máscara do WhatsApp
  const digitos = v => String(v || "").replace(/\D/g, "");
  box.querySelectorAll('input[name="whatsapp"]').forEach(i => i.addEventListener("input", e => {
    const x = digitos(e.target.value).replace(/^0+/, "").slice(0, 11);
    e.target.value = x.length > 6 ? `(${x.slice(0, 2)}) ${x.length === 11 ? x.slice(2, 7) + "-" + x.slice(7) : x.slice(2, 6) + "-" + x.slice(6)}` : x.length > 2 ? `(${x.slice(0, 2)}) ${x.slice(2)}` : x;
  }));

  // o aviso de erro some assim que a pessoa corrige o campo
  box.addEventListener("input", e => { const n = e.target.name, f = e.target.form; if (!n || !f) return; e.target.classList && e.target.classList.remove("bad"); const el = f.querySelector(`[data-e="${n}"]`); if (el) el.textContent = ""; });
  box.addEventListener("change", e => { if (e.target.name === "objetivo") { const el = e.target.form.querySelector('[data-e="objetivo"]'); if (el) el.textContent = ""; } });
  const nomeOk = n => { const p = n.trim().split(/\s+/).filter(w => /^[\p{L}'’.-]{2,}$/u.test(w)); return p.length >= 2 && p.length === n.trim().split(/\s+/).length; };
  const waOk = w => { const x = digitos(w); if (x.length !== 10 && x.length !== 11) return false; if (+x.slice(0, 2) < 11) return false; if (x.length === 11 && x[2] !== "9") return false; return !/^(\d)\1+$/.test(x.slice(2)); };

  box.querySelectorAll("form").forEach(f => f.addEventListener("submit", e => {
    e.preventDefault();
    const corretor = f.dataset.v === "corretor";
    const err = (k, m) => { const el = f.querySelector(`[data-e="${k}"]`); if (el) el.textContent = m || ""; const i = f[k]; if (i && i.classList) i.classList.toggle("bad", !!m); };
    const nome = f.nome.value.trim().replace(/\s+/g, " "), wa = f.whatsapp.value;
    const obj = corretor ? "Corretor(a)" : ((f.querySelector('input[name="objetivo"]:checked') || {}).value || "");
    const creci = corretor ? f.creci.value.trim() : "";
    let ok = true;
    if (!nomeOk(nome)) { err("nome", "Digite nome e sobrenome."); ok = false; } else err("nome");
    if (!waOk(wa)) { err("whatsapp", "Confira o WhatsApp com DDD, ex.: (93) 98130-7082."); ok = false; } else err("whatsapp");
    if (!corretor) { if (!obj) { err("objetivo", "Escolha uma opção."); ok = false; } else err("objetivo"); }
    if (corretor) { if (digitos(creci).length < 3) { err("creci", "Informe o número do seu CRECI."); ok = false; } else err("creci"); }
    if (!ok) { const b = f.querySelector(".bad"); b && b.focus(); return; }
    if (f.website.value) return; // robô

    const novo = {
      id: Math.random().toString(36).slice(2, 8) + now.toString(36).slice(-4),
      nome, whatsapp: wa, objetivo: obj, perfil: corretor ? "corretor" : "cliente",
      creci, atuacao: corretor ? f.atuacao.value.trim() : "",
      criado: Date.now(), liberado: Date.now(), ultimo: Date.now(), areas: { [AREA]: Date.now() },
    };
    gravar(novo); api.dados = novo;
    registrar(corretor ? "Corretor (quer site)" : "Primeiro acesso", novo);
    if (window.fbq) fbq("track", "Lead"); if (window.gtag) gtag("event", "generate_lead", { area: AREA });

    box.classList.add("saindo");
    document.documentElement.classList.remove("mb1-trava");
    setTimeout(() => box.remove(), 360);
    if (corretor) aviso(`Recebido, <b>${esc(primeiro(nome))}</b>! Vou te chamar no WhatsApp para falarmos do seu site.`, true, false);
    dispatchEvent(new CustomEvent("mb1:acesso", { detail: novo }));
  }));
})();
