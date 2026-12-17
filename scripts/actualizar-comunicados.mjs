// Lee las carpetas públicas de Google Drive y genera comunicados.json
// (nombre, fecha de modificación e id de cada archivo) para la sección Comunicados.
// Lo ejecuta la tarea de GitHub "Actualizar comunicados"; también se puede correr a mano: node scripts/actualizar-comunicados.mjs
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const carpetas = JSON.parse(readFileSync("comunicados.carpetas.json", "utf8"));
const decodificar = t => t.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

// Datos para mostrar y para la campanita (la leen la Academia, la app de tecnicos y el portal supervisor Tigo).
// comunicados.ajustes.json permite corregir a mano, por id de archivo: nombre, iso (fecha), tema, reemplazado, oculto (true = no se muestra).
const ajustes = existsSync("comunicados.ajustes.json") ? JSON.parse(readFileSync("comunicados.ajustes.json", "utf8")) : {};
const previo = existsSync("comunicados.json") ? JSON.parse(readFileSync("comunicados.json", "utf8")) : [];
const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
const temaDe = t => /IRULER|MATERIAL/.test(t) ? "Materiales" : /DIAGNOSTICO|TOOLBOX|PETICIONES/.test(t) ? "Toolbox" : /QUIEBRE|CASA_CERRADA|PELO|ONNET/.test(t) ? "Quiebres"
  : /REPETIDOR|PLANES/.test(t) ? "Repetidor" : /HGU|FIRMWARE|IOT|VOZ|ONT|CONECTOR/.test(t) ? "Equipos" : "General";
function datos(a, conocidos) {
  const m = a.titulo.match(/^B?(\d\d)(\d\d)(\d\d)/);
  const iso = m && m[2] >= "01" && m[2] <= "12" && m[3] >= "01" && m[3] <= "31" ? `20${m[1]}-${m[2]}-${m[3]}` : "";
  const limpio = a.titulo.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/^B?\d{6}[_ ]*/, "").replace(/_/g, " ").trim().toLowerCase();
  const d = { ...a, nombre: limpio.charAt(0).toUpperCase() + limpio.slice(1), iso, tema: temaDe(a.titulo.toUpperCase()), ...ajustes[a.id] };
  // "alta" = dia en que aparecio en la carpeta (con eso avisa la campanita). La primera lectura usa la fecha del documento.
  d.alta = conocidos ? conocidos.get(a.id) || hoy : d.iso;
  return d;
}

// comunicados.extra.json: comunicados que no son un archivo de Drive (por ejemplo, una pagina con video).
const extras = existsSync("comunicados.extra.json") ? JSON.parse(readFileSync("comunicados.extra.json", "utf8")) : [];

const salida = [];
for (const c of carpetas) {
  const res = await fetch(`https://drive.google.com/embeddedfolderview?id=${c.carpeta}&hl=es`, { headers: { "Accept-Language": "es-CL,es;q=0.9" } });
  if (!res.ok) throw new Error(`No se pudo leer la carpeta "${c.nombre}": HTTP ${res.status}`);
  const html = await res.text();
  const archivos = [];
  for (const bloque of html.split('<div class="flip-entry" ').slice(1)) {
    const id = bloque.match(/^id="entry-([\w-]+)"/)?.[1];
    const titulo = bloque.match(/class="flip-entry-title">([^<]*)</)?.[1];
    if (!id || titulo == null) continue;
    const fecha = bloque.match(/class="flip-entry-last-modified"><div>([^<]*)</)?.[1] ?? "";
    const tipo = /href="https:\/\/drive\.google\.com\/drive\/folders\//.test(bloque) ? "carpeta" : "archivo";
    archivos.push({ id, titulo: decodificar(titulo), fecha: decodificar(fecha), tipo });
  }
  if (!archivos.length && previo.find(x => x.carpeta === c.carpeta)?.archivos.length) throw new Error(`La carpeta "${c.nombre}" vino vacia: se conserva la lista anterior`);
  const antes = previo.find(x => x.carpeta === c.carpeta)?.archivos.filter(a => a.alta !== undefined);
  const conocidos = antes?.length ? new Map(antes.map(a => [a.id, a.alta])) : null;
  const completos = archivos.filter(a => !ajustes[a.id]?.oculto).map(a => datos(a, conocidos)).concat(salida.length ? [] : extras).sort((a, b) => (b.iso || b.alta).localeCompare(a.iso || a.alta));
  salida.push({ nombre: c.nombre, carpeta: c.carpeta, archivos: completos });
  console.log(`${c.nombre}: ${archivos.length} archivos`);
}

const nuevo = JSON.stringify(salida, null, 1) + "\n";
const anterior = existsSync("comunicados.json") ? readFileSync("comunicados.json", "utf8") : "";
if (nuevo === anterior) console.log("Sin cambios.");
else { writeFileSync("comunicados.json", nuevo); console.log("comunicados.json actualizado."); }
