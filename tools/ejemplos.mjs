// Genera scripts/ejemplos.js desde las sesiones 3 y 4 del curso.
// Uso: node tools/ejemplos.mjs   (requiere el repo copilot-allianz al lado de este)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.resolve(raiz, "../copilot-allianz/src");
const AREAS = {
  suscripcion: "Suscripción", siniestros: "Siniestros", comercial: "Comercial y canales", servicio: "Servicio al cliente",
  tecnica: "Técnica y actuarial", juridico: "Jurídico y cumplimiento", finanzas: "Finanzas", talento: "Talento humano", tecnologia: "Tecnología y operaciones",
};
const TIPOS = { procedimiento: "Consulta de procedimiento", checklist: "Checklist o validación", redactor: "Redactor de formato", triaje: "Clasificador o triaje", comite: "Preparador de comité" };
const BLOQUES = ["ROL", "CONTEXTO", "INSTRUCCIÓN", "FORMATO DE SALIDA", "LÍMITES"];
const lee = (archivo, nombre) => new Function(`${fs.readFileSync(path.join(src, archivo), "utf8")}; return ${nombre};`)();

function bloque(texto, nombre) {
  const lineas = texto.split("\n");
  const i = lineas.indexOf(nombre);
  if (i < 0) throw new Error(`falta el bloque ${nombre}`);
  let j = i + 1;
  while (j < lineas.length && !BLOQUES.includes(lineas[j])) j++;
  return lineas.slice(i + 1, j).join("\n").trim();
}

const casos = lee("casos4.js", "CASOS_AREA");
const catalogo = lee("sesion4.js", "CASOS4");
const TIPOS_TAREA = { seguimiento: "Seguimiento", plazos: "Plazos y vencimientos", radar: "Radar de archivos", reuniones: "Preparación de reuniones", reporte: "Reporte semanal" };
const salida = {};
const tareas = {};
for (const [id, area] of Object.entries(AREAS)) {
  const datos = lee(`areas3/${id}.js`, `S3_${id.toUpperCase()}`);
  tareas[area] = datos.tareas.map((t) => ({ nombre: t.titulo, tipo: TIPOS_TAREA[t.tipo], cuando: t.cuando, prompt: t.prompt }));
  salida[area] = datos.agentes.map((a) => {
    const cuando = (a.descripcion.match(/Úsal[oa] [^.]+\./) || [""])[0];
    const dificil = casos[id][a.tipo];
    const pruebaS3 = (t) => a.pruebas.find((p) => p.tipo === t);
    return {
      nombre: a.nombre,
      tipo: TIPOS[a.tipo],
      instrucciones: a.instrucciones,
      lienzo: {
        nombre: a.nombre,
        // "Úsalo cuando dudes..." pasa a "Cuando dudes..."
        tarea: cuando ? cuando.replace(/^Úsal[oa] (.)/, (_, l) => l.toUpperCase()) : a.descripcion,
        descripcion: a.descripcion,
        rol: bloque(a.instrucciones, "ROL"),
        contexto: bloque(a.instrucciones, "CONTEXTO"),
        pasos: bloque(a.instrucciones, "INSTRUCCIÓN"),
        fuentes: a.conocimiento,
        formato: bloque(a.instrucciones, "FORMATO DE SALIDA"),
        limites: bloque(a.instrucciones, "LÍMITES"),
      },
      sugerencias: a.sugerencias,
      pruebas: {
        "Fácil": [pruebaS3("responde")].map((p) => ({ q: p.pregunta, e: p.esperado })),
        "Difícil": [{ q: dificil.p, e: dificil.e, a: dificil.a }],
        "Sin respuesta": [pruebaS3("no responde")].map((p) => ({ q: p.pregunta, e: p.esperado })),
        "Fuera de alcance": [pruebaS3("fuera de alcance")].map((p) => ({ q: p.pregunta, e: p.esperado })),
      },
    };
  });
}
const js = (n, v) => `const ${n} = ${JSON.stringify(v, null, 1)};\n`;
fs.writeFileSync(path.join(raiz, "scripts/ejemplos.js"), `// Generado por tools/ejemplos.mjs desde el curso. No editar a mano.\n${js("EJEMPLOS", salida)}${js("TAREAS", tareas)}${js("CASOS", catalogo)}`);
console.log("ok", Object.values(salida).flat().length, "ejemplos,", catalogo.length, "casos");
