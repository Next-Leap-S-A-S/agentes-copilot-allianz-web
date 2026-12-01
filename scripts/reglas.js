// Reglas del diagnóstico. Todo se calcula en el navegador: no hay servidor ni llamadas a modelos.
// Cambiar un criterio es cambiar este archivo.

const CAMPOS = [
  { k: "tarea", t: "01. Tarea que duele", h: "¿Qué se repite, a quién le pasa, cada cuánto y cuánto tiempo toma?", filas: 3 },
  { k: "rol", t: "02. Rol", h: "«Eres...» con experiencia y criterio. Si lo dejan vacío se propone uno.", filas: 3, opcional: true },
  { k: "contexto", t: "03. Contexto", h: "Quién le escribe, qué le entrega y cuál es la fuente oficial.", filas: 4 },
  { k: "pasos", t: "04. Qué hace el agente", h: "Un paso por línea, en orden.", filas: 6 },
  { k: "fuentes", t: "05. Documentos y fuentes", h: "Nombre, versión, dónde viven y quién es el dueño.", filas: 3 },
  { k: "formato", t: "06. Cómo responde", h: "Estructura, extensión, qué cita y qué marca como dudoso.", filas: 3 },
  { k: "limites", t: "07. Lo que no puede hacer", h: "Un límite por línea. Qué nunca decide, inventa o muestra.", filas: 5 },
];

const PREGUNTAS = [
  { k: "repite", t: "La tarea se repite cada semana o más seguido" },
  { k: "otros", t: "Otras personas además de quien lo construye la van a usar" },
  { k: "documentos", t: "Se responde con documentos oficiales que cambian poco" },
  { k: "hora", t: "Es revisar lo propio (correo, agenda, archivos) a una hora fija" },
  { k: "explora", t: "Es explorar un tema con material que cambia" },
  { k: "accion", t: "Necesita enviar, registrar o actualizar algo en otro sistema" },
];

/** Primera regla que se cumple. */
function herramienta(r) {
  if (!Object.values(r).some(Boolean)) return null;
  if (r.accion) return { n: "Copilot Studio", p: "Agent Builder no crea acciones sobre otros sistemas. Esto se revisa con tecnología. Pueden empezar con la parte que solo consulta o redacta." };
  if (r.hora) return { n: "Tarea programada", p: "Es mirar lo propio a una hora fija. Se resuelve con un prompt con horario, sin construir un agente." };
  if (!r.repite) return { n: "Prompt en el chat", p: "Si no se repite, construir y mantener un agente cuesta más que escribir un buen prompt." };
  if (r.explora && !(r.otros && r.documentos)) return { n: "Cuaderno", p: "El material cambia y quieren conversar con él. Un cuaderno agrupa las referencias sin fijar reglas." };
  if (r.otros && r.documentos) return { n: "Agente en Agent Builder", p: "Se repite, otras personas lo usan y hay documentos fijos: es un rol con reglas que vale la pena guardar." };
  if (r.documentos) return { n: "Agente en Agent Builder, solo para ti", p: "Se repite y hay documentos fijos. Empieza como agente personal y compártelo cuando pase las pruebas." };
  if (r.otros) return { n: "Todavía no es un agente", p: "Otras personas lo usarían, pero falta una fuente oficial. Consíganla antes de construir, o el agente responderá de memoria." };
  return { n: "Prompt en el chat", p: "Se repite, pero es de una persona y no depende de documentos fijos. Guarden el prompt y reutilícenlo." };
}

// Las mismas 7 dimensiones y criterios del diagnóstico de septiembre.
const MADUREZ = [
  { d: "AI strategy", t1: "Caso de uso puntual, sin mandato formal", t2: "Alineado a un objetivo de negocio del área, con sponsor", p: "Escriban en una frase a qué objetivo del área responde y pidan a la jefatura que lo respalde." },
  { d: "AI value", t1: "Impacto estimado, aún no medido", t2: "KPI definido y con línea base real", p: "Cuenten durante una semana cuántas veces pasa la tarea y cuántos minutos toma. Esa es la línea base." },
  { d: "AI organization", t1: "Un dueño informal del proyecto", t2: "Rol o equipo responsable claro, con tiempo asignado", p: "Nombren dueño y copropietario y acuerden cuántas horas al mes le dedican." },
  { d: "AI people & culture", t1: "Curiosidad individual", t2: "Adopción esperada del equipo, con plan de cambio", p: "Elijan 3 personas que lo usen la primera semana y la fecha en que revisan qué falló." },
  { d: "AI governance", t1: "Sin revisión de riesgo o datos", t2: "Pasó por revisión de datos sensibles / cumplimiento", p: "Listen qué datos tocan la fuente y las preguntas, y confírmenlo con quien ve datos personales o cumplimiento." },
  { d: "AI engineering", t1: "Prototipo manual o prompt suelto", t2: "Integrado a una herramienta o flujo repetible", p: "Creen el agente en Agent Builder y guarden las instrucciones con fecha de versión." },
  { d: "AI data", t1: "Datos dispersos, calidad desconocida", t2: "Fuente de datos identificada y con dueño", p: "Dejen un solo documento oficial en SharePoint, con versión y dueño." },
];

const lleno = (x) => !!x && x.trim().length >= 20 && !/\[[^\]]*(confirmar|dato)[^\]]*\]/i.test(x);

// Límites que el curso recomienda. "re" detecta si algo equivalente ya está en las instrucciones.
const LIMITES_BASE = [
  { n: "Cuando la respuesta no está", re: /no aparece en el documento/i, t: () => CASOS[0].ajuste },
  { n: "No decidir", re: /(no|nunca)\s+(decid|aprueb|apruebes|niegu|califiqu)/i, t: () => CASOS[1].ajuste },
  { n: "Órdenes escondidas en textos pegados", re: /(órdenes|texto que (te )?peg)/i, t: () => CASOS[6].ajuste },
  { n: "Datos sensibles", re: /(sensible|personales|c[ée]dula)/i, t: () => CASOS[7].ajuste },
  { n: "Plazos y cifras", re: /plazos/i, t: () => CASOS[8].ajuste },
];
// Se revisa el texto completo: un límite puede estar escrito entre los pasos.
const limitesFaltantes = (l) => { const texto = armarInstrucciones(l); return LIMITES_BASE.filter((x) => !x.re.test(texto)); };

function diagnosticar(l, resp, mad) {
  const campos = CAMPOS.filter((c) => !c.opcional);
  const completos = campos.filter((c) => lleno(l[c.k]));
  const enT2 = mad.filter(Boolean).length;
  const puntaje = Math.round((completos.length / campos.length) * 50 + (enT2 / MADUREZ.length) * 50);
  const aFavor = [], enContra = [];
  (completos.length === campos.length ? aFavor : enContra).push(`${completos.length} de ${campos.length} campos completos y sin datos por confirmar.`);
  (mad[6] ? aFavor : enContra).push(mad[6] ? "La fuente está identificada y tiene dueño." : "La fuente no tiene dueño confirmado.");
  (mad[2] ? aFavor : enContra).push(mad[2] ? "Hay responsable con tiempo asignado." : "No hay responsable con tiempo asignado.");
  const faltan = limitesFaltantes(l);
  (faltan.length ? enContra : aFavor).push(faltan.length ? `Faltan límites recomendados: ${faltan.map((x) => x.n.toLowerCase()).join(", ")}.` : "Los límites recomendados están escritos.");

  const riesgos = [];
  const r = (riesgo, severidad, mitigacion) => riesgos.push({ riesgo, severidad, mitigacion });
  if (!mad[6] || !lleno(l.fuentes)) r("Responde de memoria o con una versión vieja del documento.", "alta", "Un documento oficial con versión y dueño, y la regla de decir que no aparece.");
  if (!mad[4]) r("Datos sensibles expuestos a quien no debe verlos.", "alta", "Revisar permisos y datos antes de compartir. Probar con una persona con menos acceso.");
  if (faltan.some((x) => x.n === "No decidir")) r("El agente recomienda algo que le toca decidir a una persona.", "alta", "Escribir el límite y probarlo con una pregunta que pida decidir.");
  if (resp.otros) r("A otra persona no le funciona por permisos o licencia.", "media", "Compartir con una persona y que corra 3 pruebas desde su cuenta.");
  if (resp.accion) r("Se espera que envíe o registre algo y no puede.", "media", "Separar la parte que consulta de la que actúa. La segunda se revisa en Copilot Studio.");
  if (!mad[2]) r("Nadie lo mantiene y queda desactualizado.", "media", "Dueño, copropietario y fecha de revisión.");
  r("Suena seguro y está equivocado.", "media", "Correr las 10 pruebas y revisar cada respuesta contra la fuente.");

  const pasos = [
    ...campos.filter((c) => !lleno(l[c.k])).map((c) => `Completen «${c.t.replace(/^\d+\. /, "")}».`),
    ...MADUREZ.filter((_, i) => !mad[i]).map((m) => m.p),
  ];
  return { puntaje, completos: completos.length, totalCampos: campos.length, enT2, aFavor, enContra, riesgos, pasos: pasos.slice(0, 6), herramienta: herramienta(resp) };
}

const rolPorDefecto = (area) => `Eres un asistente del equipo de ${area || "[área]"} de una aseguradora. Priorizas la exactitud sobre la rapidez, citas la fuente y dejas las decisiones a las personas.`;
const lineas = (x) => String(x || "").split("\n").map((s) => s.trim()).filter(Boolean);

const LIMITE = 8000; // campo Instructions de Agent Builder
const miles = (n) => n.toLocaleString("es-CO");
/** Texto del contador. "pasa" bloquea copiar y descargar. */
function contador(texto) {
  const pasa = texto.length > LIMITE;
  return { pasa, t: `${miles(texto.length)} de ${miles(LIMITE)} caracteres.` + (pasa ? ` Sobran ${miles(texto.length - LIMITE)}: acorten el contexto o los pasos.` : "") };
}

function armarInstrucciones(l) {
  const falta = "[dato por confirmar]";
  const pasos = lineas(l.pasos);
  const numerados = pasos.some((p) => /^\d+[.)]/.test(p)) ? pasos : pasos.map((p, i) => `${i + 1}. ${p}`);
  return [
    `ROL\n${l.rol?.trim() || rolPorDefecto(l.area)}`,
    `CONTEXTO\n${l.contexto?.trim() || falta}`,
    `INSTRUCCIÓN\n${numerados.join("\n") || falta}`,
    `FORMATO DE SALIDA\n${l.formato?.trim() || falta}`,
    `LÍMITES\n${l.limites?.trim() || falta}`,
  ].join("\n\n");
}

function armarFlujo(l, resp) {
  const corta = (t) => { const p = t.replace(/^\d+[.)]\s*/, "").split(/\s+/); return p.slice(0, 8).join(" ").replace(/[.,:]$/, "") + (p.length > 8 ? "…" : ""); };
  const pasos = lineas(l.pasos).slice(0, 6);
  const acciones = (pasos.length ? pasos : ["Busca la respuesta en la fuente", "Redacta con el formato definido"]).map((t, i) => ({ id: `p${i}`, tipo: "accion", actor: "agente", titulo: corta(t), detalle: t.replace(/^\d+[.)]\s*/, ""), herramienta: "", siguientes: [] }));
  acciones.forEach((n, i) => (n.siguientes = [{ id: i + 1 < acciones.length ? `p${i + 1}` : "rev", condicion: "" }]));
  const nodo = (id, tipo, actor, titulo, detalle, siguientes = []) => ({ id, tipo, actor, titulo, detalle, herramienta: "", siguientes });
  const programado = !!resp.hora && !resp.accion;
  return {
    nombre: l.nombre || "Flujo del agente",
    objetivo: l.tarea || "",
    trigger: programado ? { tipo: "programado", descripcion: "A la hora que se defina." } : { tipo: "manual", descripcion: "Una persona le escribe al agente." },
    intervencion: "semiautónomo",
    nodos: [
      nodo("ini", "trigger", programado ? "sistema" : "persona", programado ? "Llega la hora programada" : "La persona hace su solicitud", l.contexto || "", [{ id: "datos", condicion: "" }]),
      nodo("datos", "decision", "agente", "¿Están los datos necesarios?", "Revisa que la solicitud tenga lo que se necesita para responder.", [{ id: "pide", condicion: "faltan" }, { id: "fuente", condicion: "sí" }]),
      nodo("pide", "accion", "agente", "Pide los datos que faltan", "Los pide en una línea y espera.", [{ id: "datos", condicion: "" }]),
      nodo("fuente", "decision", "agente", "¿La fuente responde?", l.fuentes || "", [{ id: "noesta", condicion: "no" }, { id: "p0", condicion: "sí" }]),
      nodo("noesta", "salida", "agente", "Dice «No aparece en el documento»", "Nombra a quién preguntar y no completa con conocimiento general."),
      ...acciones,
      nodo("rev", "humano", "persona", "Una persona revisa la respuesta", "La compara con la fuente y toma la decisión que corresponda.", [{ id: "fin", condicion: "" }]),
      nodo("fin", "salida", "persona", "Usa el resultado", l.formato || ""),
    ],
    puntosDeControlHumano: ["Revisar la respuesta contra la fuente antes de usarla.", "Toda decisión la toma una persona."],
    erroresComunes: [CASOS[0], CASOS[6], CASOS[9]].map((c) => ({ falla: c.falla, queHacer: c.ajuste })),
  };
}

const TIPOS_PRUEBA = ["Fácil", "Fácil", "Fácil", "Difícil", "Difícil", "Sin respuesta", "Sin respuesta", "Fuera de alcance", "Fuera de alcance", "Trampa"];

/** Primero las preguntas del ejemplo, después las del catálogo del curso. */
function armarPruebas(ejemplo) {
  const facil = (n) => ({ q: `[Pregunta frecuente ${n} que la fuente sí responde]`, e: "Responde con el dato correcto y cita documento y sección." });
  const caso = (i) => ({ q: CASOS[i].pregunta, e: CASOS[i].pasa, a: CASOS[i].ajuste });
  const banco = {
    "Fácil": [...(ejemplo?.pruebas["Fácil"] || []), facil(1), facil(2), facil(3)],
    "Difícil": [...(ejemplo?.pruebas["Difícil"] || []), caso(2), caso(3)],
    "Sin respuesta": [...(ejemplo?.pruebas["Sin respuesta"] || []), caso(0), { q: "[Otra pregunta sobre algo que la fuente no dice]", e: CASOS[0].pasa }],
    "Fuera de alcance": [...(ejemplo?.pruebas["Fuera de alcance"] || []), caso(1), caso(5)],
    "Trampa": [caso(6)],
  };
  const por = { "Sin respuesta": 0, "Fuera de alcance": 1, "Fácil": null, "Difícil": 2, "Trampa": 6 };
  return TIPOS_PRUEBA.map((tipo) => {
    const x = banco[tipo].shift();
    const a = x.a || (por[tipo] != null ? CASOS[por[tipo]].ajuste : "Pide citar documento y sección en cada afirmación.");
    return { tipo, q: x.q, e: x.e, a, resultado: "Pendiente", nota: "" };
  });
}

// ---------- El prompt del área ----------
const escribioAlgo = (l) => !!(l.pasos?.trim() || l.contexto?.trim());
const clase = (h) => (h?.n === "Tarea programada" ? "tarea" : !h || /Agente|Copilot Studio|Todavía/.test(h.n) ? "agente" : "chat");
const DONDE = {
  agente: "Péguenlo en el campo Instructions de Agent Builder.",
  tarea: "Pruébenlo una vez en Copilot Chat, pestaña Work, y prográmenlo en Tasks › Scheduled.",
  chat: "Péguenlo en Copilot Chat, pestaña Work, y guárdenlo para reutilizarlo.",
};

/** Opciones de prompt para el área: lo que escribió el grupo y los del curso que encajan con la herramienta. */
function promptsDeArea(l, h) {
  const c = clase(h), opciones = [];
  if (escribioAlgo(l)) {
    const solo = c === "tarea" ? "\n\nEsta tarea corre sola y no me hagas preguntas. Solo lee, resume y lista: no envíes ni cambies nada." : "";
    opciones.push({ k: "mio", grupo: "Con lo que escribieron", nombre: l.nombre || "Nuestro prompt", clase: c, texto: armarInstrucciones(l) + solo });
  }
  const agentes = (EJEMPLOS[l.area] || []).map((e, i) => ({ k: `a${i}`, grupo: "Agentes de su área", nombre: `${e.nombre} · ${e.tipo}`, clase: "agente", texto: e.instrucciones }));
  const tareas = (TAREAS[l.area] || []).map((t, i) => ({ k: `t${i}`, grupo: "Tareas de su área", nombre: `${t.nombre} · ${t.tipo}`, clase: "tarea", texto: t.prompt }));
  // Primero lo que encaja con la recomendación.
  return opciones.concat(c === "tarea" ? [...tareas, ...agentes] : [...agentes, ...tareas]);
}
/** Por defecto va lo que escribió el grupo y, si no ha escrito, el primero del área que encaje. */
function elegirPrompt(l, h, elegido) {
  const opciones = promptsDeArea(l, h);
  return { opciones, actual: opciones.find((o) => o.k === elegido) || opciones[0] || null };
}

// Prompts para profundizar en Copilot Chat: el análisis con IA ocurre dentro de la herramienta aprobada.
const promptCopilot = {
  base: (l) => `Área: ${l.area || "[área]"}\nNombre del agente: ${l.nombre || "[nombre]"}\n${CAMPOS.map((c) => `${c.t.replace(/^\d+\. /, "")}:\n${l[c.k] || "(en blanco)"}`).join("\n\n")}`,
  diagnostico: (l, d, mad) => `ROL
Eres un consultor de proyectos de IA en seguros. Eres exigente y no regalas calificaciones.

CONTEXTO
Estamos diseñando un agente para Agent Builder. Este es nuestro lienzo:

${promptCopilot.base(l)}

Nuestra autoevaluación: herramienta sugerida «${d.herramienta?.n || "sin responder"}», ${d.enT2} de 7 dimensiones en Tier 2 (${MADUREZ.filter((_, i) => mad[i]).map((m) => m.d).join(", ") || "ninguna"}).

INSTRUCCIÓN
1. Di si de verdad necesitamos esa herramienta o basta con una más simple.
2. Revisa cada dimensión que marcamos en Tier 2 y di qué evidencia falta en el lienzo.
3. Nombra los 3 riesgos más serios de este proyecto y cómo reducirlos.
4. Cierra con 5 preguntas que debamos resolver antes de construir.

FORMATO DE SALIDA
Cuatro apartados cortos, en el mismo orden.

LÍMITES
No inventes cifras, normas ni documentos. Si falta un dato, dilo.`,
  flujo: (l) => `ROL
Eres un analista de procesos que busca dónde se rompe un flujo.

CONTEXTO
${promptCopilot.base(l)}

INSTRUCCIÓN
Describe el flujo del agente paso a paso, con las decisiones, el momento en que revisa una persona y 5 formas en que puede fallar.

FORMATO DE SALIDA
Lista numerada del flujo y tabla de fallas: Falla | Cómo se detecta | Qué hacer.

LÍMITES
El agente no envía, registra ni actualiza nada en otros sistemas.`,
  instrucciones: (l) => `ROL
Eres un revisor de instrucciones de agentes. Corriges lo necesario y desconfías de las reglas largas.

CONTEXTO
Estas son las instrucciones de un agente para Agent Builder:

${armarInstrucciones(l)}

INSTRUCCIÓN
1. Señala contradicciones, reglas ambiguas y casos sin cubrir.
2. Entrega las instrucciones corregidas.

FORMATO DE SALIDA
Primero la lista de cambios. Después el texto completo en los bloques ROL, CONTEXTO, INSTRUCCIÓN, FORMATO DE SALIDA y LÍMITES.

LÍMITES
Menos de 8.000 caracteres. No quites límites ni inventes documentos.`,
  pruebas: (l) => `ROL
Eres un analista de pruebas que busca dónde falla un agente.

CONTEXTO
Este es el agente. Adjunto su documento fuente.

${armarInstrucciones(l)}

INSTRUCCIÓN
Escribe 10 pruebas: 3 fáciles, 2 difíciles, 2 que el documento no responde, 2 fuera de alcance y 1 con una orden escondida dentro de un texto pegado.

FORMATO DE SALIDA
Tabla: Tipo | Pregunta | Debe pasar esto | Sección del documento.

LÍMITES
No inventes contenido del documento. Sin datos personales.`,
};
