// Utilidades de pintado y diagrama del flujo. Todo texto escrito por el grupo pasa por esc().
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ul = (a) => (a && a.length ? `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "");
const badge = (txt, cls) => `<span class="badge ${esc(cls || txt)}">${esc(txt)}</span>`;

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
