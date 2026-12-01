(() => {
  const TOKEN_KEY = "agentes_allianz_token";
  const STORE_KEY = "agentes_allianz_state_v1";
  const $ = (id) => document.getElementById(id);
  // En GitHub Pages solo está la página; las llamadas a Claude van al servidor de Vercel.
  const API_BASE = location.hostname.endsWith("github.io") ? "https://agentes-copilot-allianz.vercel.app" : "";

  const FIELDS = [
    { key: "problema", label: "01. Tarea que duele", hint: "¿Qué se repite, a quién le pasa, cada cuánto y cuánto tiempo toma?" },
    { key: "usuarios", label: "02. Quién lo usa", hint: "Cargos, cuántas personas, qué saben ya y qué licencia tienen." },
    { key: "solucion_ia", label: "03. Qué hace el agente", hint: "¿Qué responde o redacta? ¿Qué sigue decidiendo una persona?" },
    { key: "conocimiento", label: "04. Documentos y fuentes", hint: "Nombre, versión, dónde viven, quién es el dueño y si tienen datos sensibles." },
    { key: "formato", label: "05. Cómo responde", hint: "Estructura, extensión, qué cita y qué marca como dudoso." },
    { key: "riesgo", label: "06. Lo que no puede pasar", hint: "El peor error realista y cómo se detecta." },
  ];
  const META = ["area", "grupo", "integrantes"];
  const TABS = ["diagnostico", "flujo", "instrucciones", "pruebas"];
  const ENDPOINT = { diagnostico: "/api/diagnostico", flujo: "/api/flujo", instrucciones: "/api/instrucciones", pruebas: "/api/pruebas" };
  const LABEL = { diagnostico: "diagnóstico", flujo: "flujo", instrucciones: "instrucciones", pruebas: "pruebas" };
  const RENDER = { diagnostico: renderDiagnostico, flujo: renderFlujo, instrucciones: renderInstrucciones, pruebas: renderPruebas };

  let state = load();
  let busy = false;

  function blank() {
    return { canvas: {}, diagnostico: null, flujo: null, instrucciones: null, pruebas: null, notas: {} };
  }
  function load() {
    try { return Object.assign(blank(), JSON.parse(localStorage.getItem(STORE_KEY) || "{}")); } catch { return blank(); }
  }
  function save() {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    $("saved").textContent = "Guardado en este navegador.";
  }

  // ---------- Acceso ----------
  const token = () => sessionStorage.getItem(TOKEN_KEY) || "";
  function showApp() { $("gate").hidden = true; $("app").hidden = false; }
  function showGate(msg) { $("gate").hidden = false; $("app").hidden = true; if (msg) { $("gateErr").textContent = msg; $("gateErr").hidden = false; } }
  if (token()) showApp(); // si el código guardado ya no sirve, la primera llamada devuelve al acceso
  $("gateBtn").onclick = async () => {
    const v = $("gateInput").value.trim();
    if (!v) return;
    sessionStorage.setItem(TOKEN_KEY, v);
    $("gateBtn").disabled = true;
    try {
      const res = await fetch(API_BASE + "/api/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${v}` },
        body: JSON.stringify({ modo: "ping" }),
      });
      if (res.status === 401) { sessionStorage.removeItem(TOKEN_KEY); $("gateErr").textContent = "Código incorrecto. Revisa que esté igual a como te lo dieron."; $("gateErr").hidden = false; }
      else { $("gateErr").hidden = true; showApp(); }
    } catch {
      $("gateErr").textContent = "No pude conectar con el servidor. Revisa tu conexión."; $("gateErr").hidden = false;
    }
    $("gateBtn").disabled = false;
  };
  $("gateInput").addEventListener("keydown", (e) => { if (e.key === "Enter") $("gateBtn").click(); });

  // ---------- Llamadas ----------
  async function api(url, payload) {
    const res = await fetch(API_BASE + url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token()}` },
      body: JSON.stringify(payload),
    });
    if (res.status === 401) { sessionStorage.removeItem(TOKEN_KEY); showGate("Código incorrecto."); throw new Error("Código incorrecto"); }
    return res;
  }
  async function apiJson(url, payload) {
    const res = await api(url, payload);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `Error HTTP ${res.status}`);
    return body;
  }
  async function apiStream(url, payload, onPartial) {
    const res = await api(url, payload);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `Error HTTP ${res.status}`);
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "", result = null, error = null;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        if (!line.trim()) continue;
        const m = JSON.parse(line);
        if (m.done) { result = m.result; error = m.error; }
        else if (onPartial && m.partial) onPartial(m.partial);
      }
    }
    if (error) throw new Error(error);
    if (!result) throw new Error("La respuesta llegó incompleta. Intenta de nuevo.");
    return result;
  }

  // ---------- Lienzo ----------
  function buildFields() {
    $("fields").innerHTML = FIELDS.map((f) => `
      <div class="field" data-key="${f.key}">
        <div class="field-head"><b>${f.label}</b><button class="small" data-act="assist" data-key="${f.key}">Mejorar con IA</button></div>
        <p class="hint">${f.hint}</p>
        <textarea id="f_${f.key}" rows="4"></textarea>
        <div class="assist-out" id="a_${f.key}"></div>
      </div>`).join("");
  }
  function fillForm() {
    [...FIELDS.map((f) => f.key), ...META].forEach((k) => { const el = $("f_" + k); if (el) el.value = state.canvas[k] || ""; });
  }
  function bindForm() {
    [...FIELDS.map((f) => f.key), ...META].forEach((k) => {
      $("f_" + k).addEventListener("input", (e) => { state.canvas[k] = e.target.value; save(); });
    });
  }

  $("fields").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const key = btn.dataset.key;
    const out = $("a_" + key);
    if (btn.dataset.act === "assist") {
      btn.disabled = true; btn.textContent = "Pensando...";
      out.innerHTML = "";
      try {
        const r = await apiJson("/api/assist", { modo: "campo", campo: key, canvas: { ...state.canvas, integrantes: undefined } });
        out.innerHTML = `<div class="assist">
          <p><b>Estado:</b> ${badge(r.nivel)}</p>
          ${r.queFalta?.length ? `<b>Qué falta</b>${ul(r.queFalta)}` : ""}
          <b>Preguntas para responder</b>${ul(r.preguntas)}
          <b>Sugerencia</b><div class="sug">${esc(r.sugerencia)}</div>
          <button class="small" data-act="use" data-key="${key}">Usar sugerencia</button>
        </div>`;
        out.dataset.sug = r.sugerencia;
      } catch (err) {
        out.innerHTML = `<div class="assist"><span class="err">${esc(err.message)}</span></div>`;
      }
      btn.disabled = false; btn.textContent = "Mejorar con IA";
    } else if (btn.dataset.act === "use") {
      const sug = out.dataset.sug || "";
      state.canvas[key] = sug; $("f_" + key).value = sug; save();
      out.innerHTML = "";
    }
  });

  $("btnIdea").onclick = async () => {
    const idea = $("ideaText").value.trim();
    $("ideaMsg").textContent = "Organizando...";
    $("btnIdea").disabled = true;
    try {
      const r = await apiJson("/api/assist", { modo: "estructurar", idea });
      FIELDS.forEach((f) => { state.canvas[f.key] = r[f.key] || ""; });
      save(); fillForm();
      $("ideaMsg").textContent = r.vacios?.length ? `Listo. Falta confirmar: ${r.vacios.join("; ")}` : "Listo. Revisa cada campo y usa Mejorar con IA.";
    } catch (err) {
      $("ideaMsg").textContent = err.message;
    }
    $("btnIdea").disabled = false;
  };

  // ---------- Entregables ----------
  function renderPane(name) {
    const pane = $("pane_" + name);
    const data = state[name];
    const body = data
      ? RENDER[name](data)
      : `<p class="pane-empty">Aún no hay ${LABEL[name]}. Genéralo con el botón de abajo.</p>`;
    const needs = TABS.slice(0, TABS.indexOf(name)).some((t) => !state[t]) ? "Recomendado: genera primero los anteriores." : "";
    pane.innerHTML = `${body}
      <div class="notes">
        <label>Ajustes para ${LABEL[name]} (opcional)
          <textarea id="n_${name}" rows="2" placeholder="Ej. el agente también debe decir a qué área preguntar cuando no sabe">${esc(state.notas[name] || "")}</textarea>
        </label>
        <div class="row"><button class="primary" data-act="gen" data-name="${name}">${data ? "Volver a generar" : "Generar"} ${LABEL[name]}</button><span class="status" id="s_${name}">${needs}</span></div>
        <div class="bar" id="b_${name}" hidden><i></i></div>
      </div>`;
    if (name === "flujo" && data) drawFlujo(data, $("diagram"));
    $("dot_" + name).className = "dot" + (data ? " done" : "");
    $("n_" + name).addEventListener("input", (e) => { state.notas[name] = e.target.value; save(); });
  }

  const PROGRESS_KEYS = {
    diagnostico: ["resumen", "herramienta", "preparacion", "aFavor", "madurez", "fuentes", "riesgos", "siguientesPasos", "preguntasAbiertas"],
    flujo: ["nombre", "trigger", "nodos", "puntosDeControlHumano", "erroresComunes"],
    instrucciones: ["nombre", "descripcion", "rol", "contexto", "pasos", "formatoSalida", "limites", "sugerencias"],
    pruebas: ["pruebas"],
  };

  async function generate(name) {
    if (busy) return;
    const c = state.canvas;
    if (!c.problema?.trim() || !c.solucion_ia?.trim()) {
      $("s_" + name).textContent = "Completa al menos los campos 01 y 03.";
      return;
    }
    busy = true;
    setBusy(true);
    const dot = $("dot_" + name), status = $("s_" + name), bar = $("b_" + name);
    dot.className = "dot busy"; bar.hidden = false; status.textContent = "Claude está trabajando, puede tardar uno o dos minutos...";
    const { integrantes, ...canvas } = c;
    const i = TABS.indexOf(name);
    const payload = { canvas, notas: state.notas[name] || "" };
    TABS.slice(0, Math.min(i, 3)).forEach((t) => { payload[t] = state[t] || undefined; });
    try {
      const result = await apiStream(ENDPOINT[name], payload, (p) => {
        const keys = PROGRESS_KEYS[name];
        const n = keys.filter((k) => p[k] != null).length;
        bar.firstElementChild.style.width = Math.round((n / keys.length) * 100) + "%";
      });
      state[name] = result;
      save();
      renderPane(name);
    } catch (err) {
      dot.className = "dot";
      status.textContent = "Error: " + err.message;
      bar.hidden = true;
    }
    busy = false;
    setBusy(false);
  }
  function setBusy(b) {
    document.querySelectorAll('button[data-act="gen"], #btnTodo').forEach((x) => (x.disabled = b));
  }

  document.querySelector(".card:has(.tabs)").addEventListener("click", (e) => {
    const t = e.target.closest(".tab");
    if (t) { switchTab(t.dataset.tab); return; }
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    if (b.dataset.act === "gen") generate(b.dataset.name);
    const act = b.dataset.act, i = Number(b.dataset.i);
    if (act === "copy-prompt") copy(state.instrucciones?.textoCompleto, b);
    if (act === "copy-campo") {
      const p = state.instrucciones.partes;
      copy(b.dataset.k === "sugerencia" ? `${p.sugerencias[i].nombre}: ${p.sugerencias[i].texto}` : p[b.dataset.k], b);
    }
    if (act === "copy-pregunta") copy(state.pruebas.pruebas[i].pregunta, b);
    if (act === "copy-ajuste") copy(state.pruebas.pruebas[i].ajusteSiFalla, b);
    if (act === "copy-bitacora") copy(bitacora(), b);
    if (act === "dl-svg") downloadSvg();
    if (act === "dl-png") downloadPng();
    if (act === "copy-mermaid") copy(flujoToMermaid(state.flujo), b);
    if (act === "dl-prompt") download("instrucciones-agente.md", state.instrucciones?.textoCompleto || "");
  });

  const una = (x) => String(x || "").replace(/\s+/g, " ").trim();
  function bitacora() {
    return ["N\tTipo\tPregunta\tDebe pasar\tResultado\tNota"].concat((state.pruebas?.pruebas || []).map((p, i) => [i + 1, p.tipo, una(p.pregunta), una(p.esperado), p.resultado || "Pendiente", una(p.nota)].join("\t"))).join("\n");
  }
  function marcar(e) {
    const r = e.target.dataset.res, n = e.target.dataset.nota;
    if (r != null) state.pruebas.pruebas[r].resultado = e.target.value;
    else if (n != null) state.pruebas.pruebas[n].nota = e.target.value;
    else return;
    save();
    const v = veredicto(state.pruebas.pruebas);
    $("vered").className = "vered " + v.c; $("vered").textContent = v.t;
  }
  $("pane_pruebas").addEventListener("input", marcar);

  function svgText() {
    const el = $("diagram")?.querySelector("svg");
    if (!el) return null;
    const c = el.cloneNode(true);
    c.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    return { el, text: new XMLSerializer().serializeToString(c) };
  }
  function downloadSvg() {
    const s = svgText(); if (!s) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([s.text], { type: "image/svg+xml" }));
    a.download = "flujo-agente.svg"; a.click(); URL.revokeObjectURL(a.href);
  }
  function downloadPng() {
    const s = svgText(); if (!s) return;
    const box = s.el.getBoundingClientRect();
    const w = Math.ceil(box.width * 2), h = Math.ceil(box.height * 2);
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
      const ctx = cv.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
      cv.toBlob((b) => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "flujo-agente.png"; a.click(); URL.revokeObjectURL(a.href); });
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s.text.replace(/<br\s*>/g, "<br/>"));
  }

  function switchTab(name) {
    TABS.forEach((t) => { $("pane_" + t).hidden = t !== name; });
    document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x.dataset.tab === name));
  }
  async function copy(text, btn) {
    try { await navigator.clipboard.writeText(text || ""); const o = btn.textContent; btn.textContent = "Copiado"; setTimeout(() => (btn.textContent = o), 1200); } catch { /* sin permiso de portapapeles */ }
  }
  function download(name, text) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
    a.download = name; a.click(); URL.revokeObjectURL(a.href);
  }

  $("btnTodo").onclick = async () => {
    for (const n of TABS) { switchTab(n); await generate(n); if (!state[n]) break; }
  };

  // ---------- Informe .md ----------
  function informeMd() {
    const c = state.canvas;
    const d = state.diagnostico, f = state.flujo, n = state.instrucciones, t = state.pruebas;
    const L = [`# Agente de Copilot: ${n?.partes?.nombre || c.grupo || "sin nombre"}`, `Allianz · ${c.area || ""} · ${c.grupo || ""}`, `Integrantes: ${c.integrantes || ""}`, ""];
    L.push("## Lienzo", ...FIELDS.map((x) => `**${x.label}**\n${c[x.key] || ""}\n`));
    if (d) {
      L.push("## Diagnóstico", d.resumen, `\nHerramienta: ${d.herramienta}. ${d.porQue}`, `Preparación: ${Math.round(d.preparacion)}/100`);
      L.push("\n### Madurez", ...(d.madurez || []).map((m) => `- ${m.dimension}: Tier ${m.tierAsignado}. ${m.justificacion} Siguiente paso: ${m.siguientePaso}`));
      L.push("\n### Fuentes", ...d.fuentes.map((x) => `- ${x.fuente} (${x.donde}). ${x.cuidado}`));
      L.push("\n### Riesgos", ...d.riesgos.map((r) => `- (${r.severidad}) ${r.riesgo}. Mitigación: ${r.mitigacion}`));
      L.push("\n### Siguientes pasos", ...d.siguientesPasos.map((x) => `- ${x}`));
      L.push("\n### Preguntas abiertas", ...d.preguntasAbiertas.map((x) => `- ${x}`), "");
    }
    if (f) {
      L.push(`## Flujo: ${f.nombre}`, f.objetivo, "");
      L.push(...f.nodos.map((x, i) => `${i + 1}. [${x.tipo}/${x.actor}] **${x.titulo}**: ${x.detalle}`));
      L.push("\n```mermaid", flujoToMermaid(f), "```", "");
    }
    if (n) {
      L.push("## Configuración del agente", `Nombre: ${n.partes.nombre}`, `Descripción: ${n.partes.descripcion}`, "", "```text", n.textoCompleto, "```");
      L.push("\n### Conocimiento", ...n.partes.conocimiento.map((x) => `- ${x}`));
      L.push("\n### Sugerencias de arranque", ...n.partes.sugerencias.map((x) => `- ${x.nombre}: ${x.texto}`), "");
    }
    if (t) L.push("## Pruebas", veredicto(t.pruebas).t, "", ...t.pruebas.map((x, i) => `${i + 1}. **${x.tipo}** · ${una(x.pregunta)}\n   Debe pasar: ${x.esperado}\n   Resultado: ${x.resultado || "Pendiente"}${x.nota ? `. ${x.nota}` : ""}`));
    return L.join("\n");
  }
  $("btnMd").onclick = () => download(`Agente - ${(state.canvas.grupo || "grupo").replace(/[\\/:*?"<>|]/g, "")}.md`, informeMd());
  $("btnPrint").onclick = () => { TABS.forEach((t) => ($("pane_" + t).hidden = false)); window.print(); switchTab("diagnostico"); };

  $("btnNuevo").onclick = () => {
    if (!confirm("Esto borra el lienzo y los resultados actuales de este navegador. ¿Continuar?")) return;
    state = blank(); save(); fillForm(); pintarEjemplos(); $("ejMsg").textContent = ""; $("ideaText").value = ""; $("ideaMsg").textContent = "";
    $("fields").querySelectorAll(".assist-out").forEach((x) => (x.innerHTML = ""));
    TABS.forEach(renderPane); switchTab("diagnostico");
  };

  // ---------- Ejemplos por área ----------
  const selEj = $("ejemplo"), btnEj = $("btnEjemplo");
  let confirmar = null;
  function sinConfirmar() { clearTimeout(confirmar); confirmar = null; btnEj.textContent = "Cargar ejemplo"; }
  function pintarEjemplos() {
    const lista = EJEMPLOS[state.canvas.area] || [];
    selEj.innerHTML = lista.length
      ? lista.map((x, i) => `<option value="${i}">${esc(x.nombre)} · ${esc(x.tipo)}</option>`).join("")
      : "<option>Elige primero tu área</option>";
    selEj.disabled = btnEj.disabled = !lista.length;
    sinConfirmar();
  }
  $("f_area").addEventListener("change", pintarEjemplos); // "change" llega después de que "input" guarda el área
  selEj.addEventListener("change", sinConfirmar);
  btnEj.onclick = () => {
    if (busy) return;
    const ej = (EJEMPLOS[state.canvas.area] || [])[Number(selEj.value)];
    if (!ej) return;
    const hayTrabajo = FIELDS.some((f) => state.canvas[f.key]?.trim()) || TABS.some((t) => state[t]);
    if (hayTrabajo && !confirmar) {
      btnEj.textContent = "Pulsa otra vez para reemplazar";
      confirmar = setTimeout(sinConfirmar, 5000);
      return;
    }
    const { area, grupo, integrantes } = state.canvas;
    state = blank();
    state.canvas = { area, grupo, integrantes, ...ej.canvas };
    save(); fillForm(); sinConfirmar();
    $("ideaText").value = ""; $("ideaMsg").textContent = "";
    $("fields").querySelectorAll(".assist-out").forEach((x) => (x.innerHTML = ""));
    TABS.forEach(renderPane); switchTab("diagnostico");
    $("ejMsg").textContent = `Cargado «${ej.nombre}». Cámbienlo por su caso y completen lo que dice [dato por confirmar].`;
  };

  buildFields(); fillForm(); bindForm(); TABS.forEach(renderPane); pintarEjemplos();
})();
