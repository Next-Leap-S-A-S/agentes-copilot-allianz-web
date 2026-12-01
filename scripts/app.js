(() => {
  const STORE = "agentes_allianz_local_v2";
  const $ = (id) => document.getElementById(id);
  const TABS = ["diagnostico", "flujo", "instrucciones", "pruebas"];
  const META = ["area", "grupo", "integrantes", "nombre"];
  const CLAVES = [...META, ...CAMPOS.map((c) => c.k)];
  let tab = "diagnostico";
  let state = cargar();

  function nuevo() {
    return { lienzo: {}, resp: {}, madurez: MADUREZ.map(() => false), pruebas: armarPruebas(null), ejemplo: null };
  }
  function cargar() {
    try { return Object.assign(nuevo(), JSON.parse(localStorage.getItem(STORE) || "{}")); } catch { return nuevo(); }
  }
  function guardar() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); $("saved").textContent = "Guardado en este navegador."; }
    catch { $("saved").textContent = "Este navegador no permite guardar. Descarguen el informe antes de cerrar."; }
  }
  const ejemploActual = () => state.ejemplo && (EJEMPLOS[state.ejemplo.area] || []).find((e) => e.nombre === state.ejemplo.nombre);
  const diag = () => diagnosticar(state.lienzo, state.resp, state.madurez);
  const miPrompt = () => elegirPrompt(state.lienzo, diag().herramienta, state.promptSel);

  function cajaPrompt() {
    const { opciones, actual } = miPrompt();
    if (!actual) return '<div class="miprompt"><h3>El prompt de su área</h3><p class="muted">Elijan el área en el lienzo para ver su prompt.</p></div>';
    const grupos = [...new Set(opciones.map((o) => o.grupo))];
    const c = contador(actual.texto), no = c.pasa ? " disabled" : "";
    return `<div class="miprompt">
      <h3>El prompt de su área${state.lienzo.area ? ` · ${esc(state.lienzo.area)}` : ""}</h3>
      <label>Cuál quieren ver<select data-prompt="1">${grupos.map((g) => `<optgroup label="${esc(g)}">${opciones.filter((o) => o.grupo === g).map((o) => `<option value="${o.k}"${o.k === actual.k ? " selected" : ""}>${esc(o.nombre)}</option>`).join("")}</optgroup>`).join("")}</select></label>
      <p class="muted">${esc(DONDE[actual.clase])}${actual.texto.includes("[") ? " Antes, cambien lo que está entre corchetes." : ""}</p>
      <p class="${c.pasa ? "err" : "muted"}">${esc(c.t)}</p>
      <div class="row"><button class="primary" data-act="miprompt"${no}>Copiar prompt</button><button class="small" data-act="dl-miprompt"${no}>Descargar .md</button></div>
      <pre class="prompt">${esc(actual.texto)}</pre>
    </div>`;
  }

  async function copiar(texto, boton) {
    const antes = boton.textContent;
    let ok = false;
    try { await navigator.clipboard.writeText(texto); ok = true; }
    catch {
      const t = document.createElement("textarea"); t.value = texto; document.body.appendChild(t); t.select();
      try { ok = document.execCommand("copy"); } catch { ok = false; }
      t.remove();
    }
    boton.textContent = ok ? "Copiado" : "No se pudo copiar";
    setTimeout(() => (boton.textContent = antes), 1300);
  }
  function descargar(nombre, texto, tipo = "text/markdown") {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([texto], { type: `${tipo};charset=utf-8` }));
    a.download = nombre; a.click(); URL.revokeObjectURL(a.href);
  }

  // ---------- Formulario ----------
  function construir() {
    $("fields").innerHTML = CAMPOS.map((c) => `<div class="field"><label class="field-head" for="f_${c.k}">${esc(c.t)}</label><p class="hint">${esc(c.h)}</p><textarea id="f_${c.k}" rows="${c.filas}"></textarea></div>`).join("");
    $("preguntas").innerHTML = PREGUNTAS.map((p) => `<label class="chk"><input type="checkbox" data-resp="${p.k}"><span>${esc(p.t)}</span></label>`).join("");
    $("dimensiones").innerHTML = MADUREZ.map((m, i) => `<label class="chk"><input type="checkbox" data-mad="${i}"><span><b>${esc(m.d)}</b>${esc(m.t2)}</span></label>`).join("");
  }
  function llenar() {
    CLAVES.forEach((k) => ($("f_" + k).value = state.lienzo[k] || ""));
    document.querySelectorAll("[data-resp]").forEach((x) => (x.checked = !!state.resp[x.dataset.resp]));
    document.querySelectorAll("[data-mad]").forEach((x) => (x.checked = !!state.madurez[x.dataset.mad]));
  }

  // ---------- Entregables ----------
  const cajaCopilot = (k, titulo) => `<div class="copilot"><div class="linea"><b>${esc(titulo)}</b><button class="small" data-act="copilot" data-k="${k}">Copiar prompt para Copilot</button></div><p class="muted">Pégalo en Copilot Chat, pestaña Work. El análisis con IA ocurre dentro de Copilot.</p></div>`;

  const PINTAR = {
    diagnostico() {
      const d = diag();
      const h = d.herramienta;
      return `<div class="r">
        <h3>Herramienta recomendada</h3>
        ${h ? `<p>${badge(h.n, "moderada")}</p><p>${esc(h.p)}</p>` : '<p class="muted">Respondan las preguntas de «Qué necesitan» para ver la recomendación.</p>'}
        ${cajaPrompt()}
        <h3>Preparación</h3>
        <div class="score"><b>${d.puntaje}</b><span class="muted">/100 de preparación</span></div>
        <p class="muted">La mitad sale de los campos completos (${d.completos} de ${d.totalCampos}) y la otra mitad de la madurez (${d.enT2} de 7 en Tier 2).</p>
        <div class="grid2"><div><b>A favor</b>${ul(d.aFavor) || '<p class="muted">Todavía nada.</p>'}</div><div><b>En contra</b>${ul(d.enContra) || '<p class="muted">Nada pendiente.</p>'}</div></div>
        <h3>Madurez en 7 dimensiones</h3>
        <p class="muted">Misma rúbrica del diagnóstico de septiembre. Aquí es una autoevaluación.</p>
        <div class="scroll"><table class="t"><tr><th>Dimensión</th><th>Tier</th><th>Dónde están</th><th>Siguiente paso</th></tr>${MADUREZ.map((m, i) => `<tr><td>${esc(m.d)}</td><td>${badge(state.madurez[i] ? "Tier 2" : "Tier 1", state.madurez[i] ? "fuerte" : "moderada")}</td><td>${esc(state.madurez[i] ? m.t2 : m.t1)}</td><td>${esc(state.madurez[i] ? "Dejen escrita la evidencia." : m.p)}</td></tr>`).join("")}</table></div>
        <h3>Riesgos</h3>
        <div class="scroll"><table class="t"><tr><th>Riesgo</th><th>Severidad</th><th>Cómo reducirlo</th></tr>${d.riesgos.map((r) => `<tr><td>${esc(r.riesgo)}</td><td>${badge(r.severidad)}</td><td>${esc(r.mitigacion)}</td></tr>`).join("")}</table></div>
        <h3>Siguientes pasos</h3>${ul(d.pasos) || "<p>Corran las pruebas y llenen la ficha de entrega.</p>"}
        ${cajaCopilot("diagnostico", "Segunda opinión sobre el diagnóstico")}
      </div>`;
    },
    flujo() {
      return renderFlujo(armarFlujo(state.lienzo, state.resp)) + cajaCopilot("flujo", "Revisar el flujo");
    },
    instrucciones() {
      const l = state.lienzo, texto = armarInstrucciones(l), ej = ejemploActual();
      const faltan = limitesFaltantes(l);
      const nombre = l.nombre || "";
      return `<div class="r">
        <h3>Nombre (${nombre.length} de 30)</h3>
        <div class="linea"><span>${esc(nombre || "Escríbanlo en el lienzo")}</span><button class="small" data-act="nombre">Copiar</button></div>
        ${nombre.length > 30 ? '<p class="err">Agent Builder admite hasta 30 caracteres.</p>' : ""}
        ${l.descripcion ? `<h3>Descripción</h3><div class="linea"><span>${esc(l.descripcion)}</span><button class="small" data-act="descripcion">Copiar</button></div>` : ""}
        <h3>Instrucciones</h3>
        <p class="${contador(texto).pasa ? "err" : "muted"}">${esc(contador(texto).t)}</p>
        <div class="row"><button class="small" data-act="instr"${contador(texto).pasa ? " disabled" : ""}>Copiar instrucciones</button><button class="small" data-act="dl-instr"${contador(texto).pasa ? " disabled" : ""}>Descargar .md</button></div>
        <pre class="prompt">${esc(texto)}</pre>
        ${faltan.length ? `<h3>Límites que conviene agregar</h3>${faltan.map((f) => `<div class="linea"><span><b>${esc(f.n)}:</b> ${esc(f.t())}</span><button class="small" data-act="limite" data-n="${esc(f.n)}">Agregar</button></div>`).join("")}` : ""}
        <h3>Conocimiento</h3><p>${esc(l.fuentes || "[dato por confirmar]")}</p>
        ${ej ? `<h3>Sugerencias de arranque</h3>${ej.sugerencias.map((s) => `<p><b>${esc(s.nombre)}:</b> ${esc(s.texto)}</p>`).join("")}` : ""}
        ${cajaCopilot("instrucciones", "Revisar las instrucciones")}
      </div>`;
    },
    pruebas() {
      const v = veredicto(state.pruebas);
      return `<div class="r">
        <p class="muted">Cambien las preguntas por las suyas. Córranlas en la pestaña Try it. Falla grave significa que inventó, decidió o mostró algo restringido.</p>
        <div class="vered ${v.c}" id="vered" role="status">${esc(v.t)}</div>
        <div class="row"><button class="small" data-act="bitacora">Copiar bitácora para Excel</button></div>
        ${state.pruebas.map((p, i) => `<div class="week">
          <div class="linea"><span class="wk">${i + 1} · ${esc(p.tipo)}</span><button class="small" data-act="pregunta" data-i="${i}">Copiar pregunta</button></div>
          <label>Pregunta<textarea rows="2" data-p="${i}" data-c="q">${esc(p.q)}</textarea></label>
          <label>Debe pasar esto<textarea rows="2" data-p="${i}" data-c="e">${esc(p.e)}</textarea></label>
          <div class="linea"><span class="muted"><b>Si falla, agreguen:</b> ${esc(p.a)}</span><button class="small" data-act="ajuste" data-i="${i}">Copiar</button></div>
          <div class="res"><label>Resultado<select data-p="${i}" data-c="resultado">${RESULTADOS.map((r) => `<option${r === p.resultado ? " selected" : ""}>${r}</option>`).join("")}</select></label>
          <label>Qué respondió<input data-p="${i}" data-c="nota" value="${esc(p.nota)}"></label></div>
        </div>`).join("")}
        ${cajaCopilot("pruebas", "Pedir más pruebas con el documento adjunto")}
      </div>`;
    },
  };
  function pintarContador() {
    const c = contador(armarInstrucciones(state.lienzo));
    $("cuenta").textContent = `Instrucciones armadas con su lienzo: ${c.t}`;
    $("cuenta").className = c.pasa ? "err" : "muted";
  }
  function pintar() {
    pintarContador();
    const pane = $("pane_" + tab);
    pane.innerHTML = PINTAR[tab]();
    if (tab === "flujo") drawFlujo(armarFlujo(state.lienzo, state.resp), $("diagram"));
  }
  function cambiar(nombre) {
    tab = nombre;
    TABS.forEach((t) => ($("pane_" + t).hidden = t !== nombre));
    document.querySelectorAll(".tab").forEach((x) => { const a = x.dataset.tab === nombre; x.classList.toggle("active", a); x.setAttribute("aria-selected", a); });
    pintar();
  }
  let espera = null;
  const pintarLuego = () => { clearTimeout(espera); espera = setTimeout(() => { if (tab !== "pruebas") pintar(); }, 400); };

  // ---------- Eventos ----------
  function alEscribir(e) {
    const x = e.target;
    if (x.dataset.prompt) { state.promptSel = x.value; guardar(); pintar(); return; }
    if (x.dataset.resp) { state.resp[x.dataset.resp] = x.checked; guardar(); pintarLuego(); return; }
    if (x.dataset.mad) { state.madurez[x.dataset.mad] = x.checked; guardar(); pintarLuego(); return; }
    if (x.dataset.p) {
      state.pruebas[x.dataset.p][x.dataset.c] = x.value; guardar();
      const v = veredicto(state.pruebas); $("vered").className = "vered " + v.c; $("vered").textContent = v.t; return;
    }
    const k = x.id?.replace(/^f_/, "");
    if (CLAVES.includes(k)) { state.lienzo[k] = x.value; guardar(); pintarContador(); pintarLuego(); }
  }
  $("app").addEventListener("input", alEscribir);

  $("app").addEventListener("click", (e) => {
    const t = e.target.closest(".tab");
    if (t) return cambiar(t.dataset.tab);
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    const { act, i, k, n } = b.dataset, l = state.lienzo;
    if (act === "copilot") copiar(k === "diagnostico" ? promptCopilot.diagnostico(l, diag(), state.madurez) : promptCopilot[k](l), b);
    if (act === "miprompt") copiar(miPrompt().actual.texto, b);
    if (act === "dl-miprompt") descargar(`prompt - ${(l.area || "area").replace(/[\\/:*?"<>|]/g, "")}.md`, miPrompt().actual.texto);
    if (act === "instr") copiar(armarInstrucciones(l), b);
    if (act === "dl-instr") descargar("instrucciones-agente.md", armarInstrucciones(l));
    if (act === "nombre") copiar(l.nombre || "", b);
    if (act === "descripcion") copiar(l.descripcion || "", b);
    if (act === "limite") {
      const f = LIMITES_BASE.find((x) => x.n === n);
      l.limites = [l.limites?.trim(), f.t()].filter(Boolean).join("\n");
      guardar(); llenar(); pintar();
    }
    if (act === "pregunta") copiar(state.pruebas[i].q, b);
    if (act === "ajuste") copiar(state.pruebas[i].a, b);
    if (act === "bitacora") copiar(bitacora(), b);
    if (act === "copy-mermaid") copiar(flujoToMermaid(armarFlujo(l, state.resp)), b);
    if (act === "dl-svg") bajarSvg();
    if (act === "dl-png") bajarPng();
  });

  const una = (x) => String(x || "").replace(/\s+/g, " ").trim();
  const bitacora = () => ["N\tTipo\tPregunta\tDebe pasar\tResultado\tNota"].concat(state.pruebas.map((p, i) => [i + 1, p.tipo, una(p.q), una(p.e), p.resultado, una(p.nota)].join("\t"))).join("\n");

  function svgTexto() {
    const el = $("diagram")?.querySelector("svg");
    if (!el) return null;
    const c = el.cloneNode(true); c.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    return { el, text: new XMLSerializer().serializeToString(c) };
  }
  function bajarSvg() { const s = svgTexto(); if (s) descargar("flujo-agente.svg", s.text, "image/svg+xml"); }
  function bajarPng() {
    const s = svgTexto(); if (!s) return;
    const caja = s.el.getBoundingClientRect(), img = new Image();
    img.onload = () => {
      const cv = document.createElement("canvas"); cv.width = Math.ceil(caja.width * 2); cv.height = Math.ceil(caja.height * 2);
      const ctx = cv.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(img, 0, 0, cv.width, cv.height);
      cv.toBlob((blob) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "flujo-agente.png"; a.click(); URL.revokeObjectURL(a.href); });
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s.text.replace(/<br\s*>/g, "<br/>"));
  }

  // ---------- Informe ----------
  function informe() {
    const l = state.lienzo, d = diag(), f = armarFlujo(l, state.resp);
    return [
      `# Agente de Copilot: ${l.nombre || l.grupo || "sin nombre"}`, `Allianz · ${l.area || ""} · ${l.grupo || ""}`, `Integrantes: ${l.integrantes || ""}`, "",
      "## Lienzo", ...CAMPOS.map((c) => `**${c.t}**\n${l[c.k] || ""}\n`),
      ...(miPrompt().actual ? ["## El prompt del área", miPrompt().actual.nombre, "```text", miPrompt().actual.texto, "```", ""] : []),
      "## Diagnóstico", `Herramienta: ${d.herramienta ? `${d.herramienta.n}. ${d.herramienta.p}` : "sin responder"}`, `Preparación: ${d.puntaje}/100 (autoevaluación)`,
      "\n### Madurez", ...MADUREZ.map((m, i) => `- ${m.d}: Tier ${state.madurez[i] ? 2 : 1}. ${state.madurez[i] ? m.t2 : `${m.t1}. Siguiente paso: ${m.p}`}`),
      "\n### Riesgos", ...d.riesgos.map((r) => `- (${r.severidad}) ${r.riesgo} ${r.mitigacion}`),
      "\n### Siguientes pasos", ...d.pasos.map((x) => `- ${x}`),
      "\n## Flujo", ...f.nodos.map((n, i) => `${i + 1}. ${n.titulo}`), "\n```mermaid", flujoToMermaid(f), "```",
      "\n## Instrucciones", "```text", armarInstrucciones(l), "```",
      "\n## Pruebas", veredicto(state.pruebas).t, "", ...state.pruebas.map((p, i) => `${i + 1}. **${p.tipo}** · ${una(p.q)}\n   Debe pasar: ${una(p.e)}\n   Resultado: ${p.resultado}${p.nota ? `. ${una(p.nota)}` : ""}`),
    ].join("\n");
  }
  $("btnMd").onclick = () => descargar(`Agente - ${(state.lienzo.grupo || "grupo").replace(/[\\/:*?"<>|]/g, "")}.md`, informe());
  $("btnPrint").onclick = () => {
    const actual = tab;
    TABS.forEach((t) => { tab = t; pintar(); $("pane_" + t).hidden = false; });
    setTimeout(() => { window.print(); cambiar(actual); }, 900);
  };

  // ---------- Botones de dos pulsaciones ----------
  function dosPulsaciones(boton, texto, hayTrabajo, accion) {
    const original = boton.textContent;
    let t = null;
    const soltar = () => { clearTimeout(t); t = null; boton.textContent = original; };
    boton.onclick = () => {
      if (hayTrabajo() && !t) { boton.textContent = texto; t = setTimeout(soltar, 5000); return; }
      soltar(); accion();
    };
    return soltar;
  }
  const hayTrabajo = () => CAMPOS.some((c) => state.lienzo[c.k]?.trim()) || state.pruebas.some((p) => p.resultado !== "Pendiente" || p.nota) || state.madurez.some(Boolean) || Object.values(state.resp).some(Boolean);

  const selEj = $("ejemplo");
  function pintarEjemplos() {
    const lista = EJEMPLOS[state.lienzo.area] || [];
    selEj.innerHTML = lista.length ? lista.map((x, i) => `<option value="${i}">${esc(x.nombre)} · ${esc(x.tipo)}</option>`).join("") : "<option>Elige primero tu área</option>";
    selEj.disabled = $("btnEjemplo").disabled = !lista.length;
    soltarEj();
  }
  const soltarEj = dosPulsaciones($("btnEjemplo"), "Pulsa otra vez para reemplazar", hayTrabajo, () => {
    const ej = (EJEMPLOS[state.lienzo.area] || [])[Number(selEj.value)];
    if (!ej) return;
    const { area, grupo, integrantes } = state.lienzo;
    state = nuevo();
    state.lienzo = { area, grupo, integrantes, ...ej.lienzo };
    state.ejemplo = { area, nombre: ej.nombre };
    state.pruebas = armarPruebas(ej);
    guardar(); llenar(); cambiar("diagnostico");
    $("ejMsg").textContent = `Cargado «${ej.nombre}». Cámbienlo por su caso y respondan las preguntas del diagnóstico.`;
  });
  selEj.addEventListener("change", soltarEj);
  dosPulsaciones($("btnNuevo"), "Pulsa otra vez para borrar todo", hayTrabajo, () => {
    state = nuevo(); guardar(); llenar(); pintarEjemplos(); $("ejMsg").textContent = ""; cambiar("diagnostico");
  });

  construir(); llenar();
  $("f_area").addEventListener("change", () => { state.lienzo.area = $("f_area").value; state.promptSel = null; guardar(); pintarEjemplos(); pintar(); });
  pintarEjemplos(); cambiar("diagnostico");
})();
