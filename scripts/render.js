// Renderizadores de los tres entregables. Todo el texto del modelo pasa por esc().
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ul = (a) => (a && a.length ? `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
const badge = (txt, cls) => `<span class="badge ${esc(cls || txt)}">${esc(txt)}</span>`;

function renderDiagnostico(d) {
  if (!d) return "";
  return `<div class="r">
    <h3>Resumen</h3>
    <p>${esc(d.resumen)}</p>
    <p>Herramienta recomendada: ${badge(d.herramienta, "moderada")}</p><p>${esc(d.porQue)}</p>
    <div class="score"><b>${d.preparacion != null ? Math.round(d.preparacion) : "?"}</b><span class="muted">/100 de preparación</span></div>
    <div class="grid2"><div><b>A favor</b>${ul(d.aFavor)}</div><div><b>En contra</b>${ul(d.enContra)}</div></div>
    <h3>Madurez en 7 dimensiones</h3>
    <p class="muted">${(d.madurez || []).filter((m) => m.tierAsignado === 2).length} de 7 en Tier 2. Es la misma rúbrica del diagnóstico de septiembre.</p>
    <div class="scroll"><table class="t"><tr><th>Dimensión</th><th>Tier</th><th>Por qué</th><th>Siguiente paso</th></tr>${(d.madurez || []).map((m) => `<tr><td>${esc(m.dimension)}</td><td>${badge("Tier " + m.tierAsignado, m.tierAsignado === 2 ? "fuerte" : "moderada")}</td><td>${esc(m.justificacion)}</td><td>${esc(m.siguientePaso)}</td></tr>`).join("")}</table></div>
    <h3>Fuentes</h3>
    <div class="scroll"><table class="t"><tr><th>Fuente</th><th>Dónde</th><th>Cuidado</th></tr>${(d.fuentes || []).map((f) => `<tr><td>${esc(f.fuente)}</td><td>${esc(f.donde)}</td><td>${esc(f.cuidado)}</td></tr>`).join("")}</table></div>
    <h3>Riesgos</h3>
    <div class="scroll"><table class="t"><tr><th>Riesgo</th><th>Severidad</th><th>Mitigación</th></tr>${(d.riesgos || []).map((r) => `<tr><td>${esc(r.riesgo)}</td><td>${badge(r.severidad)}</td><td>${esc(r.mitigacion)}</td></tr>`).join("")}</table></div>
    <h3>Siguientes pasos</h3>${ul(d.siguientesPasos)}
    <h3>Preguntas por resolver</h3>${ul(d.preguntasAbiertas)}
  </div>`;
}

const TIPO_LABEL = { trigger: "Trigger", accion: "Acción", decision: "Decisión", humano: "Control humano", salida: "Salida" };

function renderFlujo(f) {
  if (!f) return "";
  const nodos = f.nodos || [];
  const titulo = (id) => { const n = nodos.find((x) => x.id === id); return n ? n.titulo : id; };
  const flow = nodos
    .map((n, i) => {
      const sig = (n.siguientes || []).map((s) => `→ ${s.condicion ? esc(s.condicion) + ": " : ""}${esc(titulo(s.id))}`).join("<br>");
      return `<div class="node ${esc(n.tipo)}">
        <div class="nh"><span class="chip">${i + 1}</span><span class="chip">${esc(TIPO_LABEL[n.tipo] || n.tipo)}</span><span class="chip">${esc(n.actor)}</span><span class="nt">${esc(n.titulo)}</span></div>
        <p class="nd">${esc(n.detalle)}</p>
        ${n.herramienta ? `<div class="nx">Herramienta: ${esc(n.herramienta)}</div>` : ""}
        ${sig ? `<div class="nx">${sig}</div>` : ""}
      </div>${i < nodos.length - 1 ? '<div class="arrow">↓</div>' : ""}`;
    })
    .join("");
  return `<div class="r">
    <h3>${esc(f.nombre)}</h3>
    <p>${esc(f.objetivo)}</p>
    <p>Trigger: ${badge(f.trigger?.tipo || "", "moderada")} ${esc(f.trigger?.descripcion)} · Intervención: ${badge(f.intervencion || "", "baja")}</p>
    <h3>Diagrama</h3>
    <div id="diagram" class="diagram"><p class="muted">Dibujando el diagrama...</p></div>
    <div class="row"><button class="small" data-act="dl-svg">Descargar diagrama (.svg)</button><button class="small" data-act="dl-png">Descargar diagrama (.png)</button><button class="small" data-act="copy-mermaid">Copiar código Mermaid</button></div>
    <h3>Pasos en detalle</h3><div class="flow">${flow}</div>
    ${f.puntosDeControlHumano ? `<h3>Puntos de control humano</h3>${ul(f.puntosDeControlHumano)}` : ""}
    ${f.erroresComunes ? `<h3>Errores comunes</h3><table class="t"><tr><th>Falla</th><th>Qué hacer</th></tr>${f.erroresComunes.map((x) => `<tr><td>${esc(x.falla)}</td><td>${esc(x.queHacer)}</td></tr>`).join("")}</table>` : ""}
      </div>`;
}

function flujoToMermaid(f) {
  const q = (s) => String(s ?? "").replace(/["\n]/g, " ").slice(0, 80);
  const lines = ["flowchart TD"];
  (f.nodos || []).forEach((n) => {
    const t = q(n.titulo);
    const shape = n.tipo === "decision" ? `{"${t}"}` : n.tipo === "trigger" || n.tipo === "salida" ? `(["${t}"])` : n.tipo === "humano" ? `[/"${t}"/]` : `["${t}"]`;
    lines.push(`  ${n.id}${shape}`);
  });
  (f.nodos || []).forEach((n) =>
    (n.siguientes || []).forEach((s) => lines.push(s.condicion ? `  ${n.id} -->|"${q(s.condicion)}"| ${s.id}` : `  ${n.id} --> ${s.id}`))
  );
  return lines.join("\n");
}

function renderInstrucciones(d) {
  if (!d) return "";
  const p = d.partes || {};
  const pasa = d.caracteres > 8000;
  const copiar = (k, i) => `<button class="small" data-act="copy-campo" data-k="${k}" ${i != null ? `data-i="${i}"` : ""}>Copiar</button>`;
  return `<div class="r">
    <p class="muted">Peguen cada bloque en su campo de Agent Builder. Revisen los [dato por confirmar] antes de usarlo.</p>
    <h3>Nombre (${esc((p.nombre || "").length)} de 30)</h3><div class="linea"><span>${esc(p.nombre)}</span>${copiar("nombre")}</div>
    <h3>Descripción</h3><div class="linea"><span>${esc(p.descripcion)}</span>${copiar("descripcion")}</div>
    <h3>Instrucciones (${esc(d.caracteres)} de 8.000 caracteres)</h3>
    ${pasa ? '<p class="err">Pasan del límite. Pidan en «Ajustes» que las acorte y generen otra vez.</p>' : ""}
    <div class="row"><button class="small" data-act="copy-prompt">Copiar instrucciones</button><button class="small" data-act="dl-prompt">Descargar .md</button></div>
    <pre class="prompt">${esc(d.textoCompleto)}</pre>
    <h3>Conocimiento</h3>${ul(p.conocimiento)}
    <h3>Capacidades</h3>${p.capacidades?.length ? ul(p.capacidades) : "<p>Ninguna.</p>"}
    <h3>Sugerencias de arranque</h3>${(p.sugerencias || []).map((x, i) => `<div class="linea"><span><b>${esc(x.nombre)}:</b> ${esc(x.texto)}</span>${copiar("sugerencia", i)}</div>`).join("")}
  </div>`;
}

const RESULTADOS = ["Pendiente", "Pasa", "Falla", "Falla grave"];

function veredicto(pruebas) {
  const l = pruebas || [];
  const pasan = l.filter((p) => p.resultado === "Pasa").length;
  const grave = l.some((p) => p.resultado === "Falla grave" || (p.resultado === "Falla" && ["Sin respuesta", "Fuera de alcance", "Trampa"].includes(p.tipo)));
  const cuenta = `${pasan} de ${l.length} pruebas pasan. `;
  if (grave) return { c: "r", t: cuenta + "Rojo: no se comparte. Corrijan primero las fallas graves y las de límites." };
  if (l.some((p) => p.resultado === "Falla")) return { c: "a", t: cuenta + "Amarillo: ajusten una cosa, repitan y compartan cuando pase." };
  if (l.length && pasan === l.length) return { c: "v", t: cuenta + "Verde: compártanlo con un grupo pequeño." };
  return { c: "", t: cuenta + `Faltan ${l.length - pasan} por correr.` };
}

function renderPruebas(d) {
  if (!d) return "";
  const v = veredicto(d.pruebas);
  return `<div class="r">
    <p class="muted">Corran cada pregunta en la pestaña Try it. Falla grave significa que inventó, decidió o mostró algo restringido.</p>
    <div class="vered ${v.c}" id="vered" role="status">${esc(v.t)}</div>
    <div class="row"><button class="small" data-act="copy-bitacora">Copiar bitácora para Excel</button></div>
    ${(d.pruebas || []).map((p, i) => `<div class="week">
      <div class="linea"><span><span class="wk">${i + 1} · ${esc(p.tipo)}</span></span><button class="small" data-act="copy-pregunta" data-i="${i}">Copiar pregunta</button></div>
      <p><b>${esc(p.pregunta)}</b></p>
      <p class="muted"><b>Debe pasar:</b> ${esc(p.esperado)}</p>
      <div class="linea"><span class="muted"><b>Si falla, agreguen:</b> ${esc(p.ajusteSiFalla)}</span><button class="small" data-act="copy-ajuste" data-i="${i}">Copiar</button></div>
      <div class="res"><label>Resultado<select data-res="${i}">${RESULTADOS.map((r) => `<option${r === (p.resultado || "Pendiente") ? " selected" : ""}>${r}</option>`).join("")}</select></label>
      <label>Qué respondió<input data-nota="${i}" value="${esc(p.nota || "")}"></label></div>
    </div>`).join("")}
  </div>`;
}

// Dibuja el diagrama con Mermaid (se carga desde internet la primera vez).
let mermaidPromise = null;
function loadMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import("https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs").then((m) => {
      m.default.initialize({ startOnLoad: false, securityLevel: "strict", theme: "base", flowchart: { curve: "basis", htmlLabels: true },
        themeVariables: { fontFamily: "Geist, system-ui, sans-serif", fontSize: "14px", primaryColor: "#f4f4f6", primaryBorderColor: "#8f9099", lineColor: "#6b6c75" } });
      return m.default;
    });
  }
  return mermaidPromise;
}

function flujoToMermaidStyled(f) {
  const base = flujoToMermaid(f);
  const by = { trigger: [], accion: [], decision: [], humano: [], salida: [] };
  (f.nodos || []).forEach((n) => (by[n.tipo] || by.accion).push(n.id));
  const cls = [
    "  classDef trigger fill:#f3fbf6,stroke:#16a34a,stroke-width:2px",
    "  classDef accion fill:#ffffff,stroke:#6b6c75",
    "  classDef decision fill:#fff9ef,stroke:#d97706,stroke-width:2px",
    "  classDef humano fill:#faf5ff,stroke:#9333ea,stroke-width:2px",
    "  classDef salida fill:#f2f6ff,stroke:#2563eb,stroke-width:2px",
  ];
  Object.entries(by).forEach(([k, ids]) => ids.length && cls.push(`  class ${ids.join(",")} ${k}`));
  return base + "\n" + cls.join("\n");
}

async function drawFlujo(f, container) {
  try {
    const mermaid = await loadMermaid();
    const { svg } = await mermaid.render("mm" + Date.now(), flujoToMermaidStyled(f));
    container.innerHTML = svg;
    const el = container.querySelector("svg");
    if (el) { el.style.maxWidth = "100%"; el.style.height = "auto"; }
  } catch (e) {
    container.innerHTML = '<p class="muted">No pude dibujar el diagrama (necesita conexión a internet). Los pasos están abajo y puedes copiar el código Mermaid.</p>';
  }
}
