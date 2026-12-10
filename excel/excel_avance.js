// Excel de avance con imagen corporativa (solo técnicos). Requiere ExcelJS y recursos.js.
// Recibe las mismas filas que arma el botón "Exportar a Excel" de la Academia.
async function generarExcelAvance({ avance, evaluaciones = [], fallas = [], fecha = new Date() }) {
  const C = { oscuro: "00224D", marino: "003575", azul: "3C62AC", ambar: "F0A500", verde: "1F7A45", rojo: "C0392B", gris: "CBD2DE", linea: "D9DBE0", banda: "F4F6FA", tinta: "334155" };
  const argb = h => ({ argb: "FF" + h });
  const relleno = h => ({ type: "pattern", pattern: "solid", fgColor: argb(h) });
  const letra = (size = 10, bold = false, color = C.tinta, name = "Segoe UI") => ({ name, size, bold, color: argb(color) });
  const fino = { style: "thin", color: argb(C.linea) };
  const caja = { top: fino, left: fino, bottom: fino, right: fino };
  const centro = { horizontal: "center", vertical: "middle", wrapText: true };
  const izq = { horizontal: "left", vertical: "middle", indent: 1 };
  const fechaTexto = fecha.toLocaleDateString("es-CL", { day: "2-digit", month: "2-digit", year: "numeric" }).replace(/\//g, "-");

  // ---------- datos ----------
  const tecnicos = avance.filter(f => f["Nivel"] === "Técnico");
  if (!tecnicos.length) throw new Error("No hay técnicos en los datos");
  const cursos = Object.keys(tecnicos[0]).filter(k => /^[A-Z]+-\d+ /.test(k));
  const limpio = (v, clave) => !v ? "Sin dato" : clave === "Empresa" && v.toUpperCase() === "COBRA" ? "Cobra" : v;
  const estado = v => {
    v = String(v ?? "");
    if (v === "Aprobado") return "ok";
    if (v.startsWith("Reprob")) return "no";
    if (v === "No aplica") return "na";
    return parseInt(v, 10) > 0 ? "go" : "sin";
  };
  const gente = tecnicos.map(f => {
    const est = cursos.map(c => estado(f[c]));
    return { f, est, nombre: f["Nombre"], zona: limpio(f["Zona"]), agencia: limpio(f["Agencia"]), empresa: limpio(f["Empresa"], "Empresa"),
      aprobados: est.filter(e => e === "ok").length, encurso: est.filter(e => e === "go").length, reprobo: est.includes("no"),
      avance: (parseInt(f["Avance total"], 10) || 0) / 100, ultima: f["Última actividad"] || "", activo: !!f["Última actividad"] };
  }).sort((a, b) => (a.reprobo ? 0 : a.activo ? 1 : 2) - (b.reprobo ? 0 : b.activo ? 1 : 2) || b.avance - a.avance || a.nombre.localeCompare(b.nombre));
  const N = gente.length;
  const porCurso = cursos.map((c, i) => {
    const n = e => gente.filter(g => g.est[i] === e).length;
    const [code, ...resto] = c.split(" ");
    const aplica = N - n("na");
    return { code, nombre: resto.join(" "), ok: n("ok"), go: n("go"), no: n("no"), sin: n("sin"), aplica };
  });
  const agrupar = clave => {
    const m = new Map();
    for (const g of gente) {
      const x = m.get(g[clave]) || { nombre: g[clave], total: 0, activos: 0, aprobados: 0 };
      x.total++; x.activos += g.activo ? 1 : 0; x.aprobados += g.aprobados; m.set(g[clave], x);
    }
    return [...m.values()].sort((a, b) => (a.nombre === "Sin dato") - (b.nombre === "Sin dato") || b.total - a.total || a.nombre.localeCompare(b.nombre));
  };
  const agencias = agrupar("agencia"), empresas = agrupar("empresa");
  const activos = gente.filter(g => g.activo).length;

  // ---------- dibujo ----------
  const cargar = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const [cobra, tigo, foto] = await Promise.all([RECURSOS.cobra, RECURSOS.tigo, RECURSOS.foto].map(cargar));
  const lienzo = (w, h) => { const cv = document.createElement("canvas"); cv.width = w * 2; cv.height = h * 2; const x = cv.getContext("2d"); x.scale(2, 2); return [cv, x]; };
  const FUENTE = '"Segoe UI", Helvetica, Arial, sans-serif';

  function encabezado(w, h, titulo, bajada) {
    const [cv, x] = lienzo(w, h);
    x.fillStyle = "#" + C.oscuro; x.fillRect(0, 0, w, h);
    const fw = w * 0.55, esc = Math.max(fw / foto.width, h / foto.height);
    const [tmp, t] = lienzo(Math.round(fw), h);
    t.drawImage(foto, (fw - foto.width * esc) / 2, (h - foto.height * esc) * 0.4, foto.width * esc, foto.height * esc);
    t.globalCompositeOperation = "destination-in";
    const g = t.createLinearGradient(0, 0, fw * 0.75, 0);
    g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.59)");
    t.fillStyle = g; t.fillRect(0, 0, fw, h);
    x.drawImage(tmp, w - fw, 0, fw, h);
    const th = h * 0.36, tw = tigo.width * th / tigo.height, ch = h * 0.34, cw = cobra.width * ch / cobra.height;
    let px = w - 20 - tw;
    x.drawImage(tigo, px, (h - th) / 2, tw, th);
    px -= 18; x.fillStyle = "rgba(255,255,255,.65)"; x.fillRect(px, h * 0.28, 1, h * 0.44);
    x.drawImage(cobra, px - 18 - cw, (h - ch) / 2, cw, ch);
    x.fillStyle = "#" + C.ambar; x.fillRect(0, h * 0.22, 5, h * 0.56);
    x.textBaseline = "middle"; x.fillStyle = "#fff";
    x.font = `300 ${Math.round(h * 0.28)}px ${FUENTE}`; x.fillText(titulo, 20, h * 0.40);
    x.fillStyle = "#C9D7EE"; x.font = `400 ${Math.max(10, Math.round(h * 0.13))}px ${FUENTE}`; x.fillText(bajada, 21, h * 0.74);
    return cv;
  }
  function marco(w, h, titulo) {
    const [cv, x] = lienzo(w, h);
    x.fillStyle = "#fff"; x.fillRect(0, 0, w, h);
    x.strokeStyle = "#" + C.linea; x.strokeRect(0.5, 0.5, w - 1, h - 1);
    x.fillStyle = "#" + C.marino; x.fillRect(0, 0, w, 3);
    x.font = `600 13px ${FUENTE}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(titulo, w / 2, 22);
    return [cv, x];
  }
  function leyenda(x, w, y, items) {
    x.font = `400 11px ${FUENTE}`; x.textAlign = "left";
    const anchos = items.map(([t]) => x.measureText(t).width + 30);
    let px = (w - anchos.reduce((a, b) => a + b, 0)) / 2;
    items.forEach(([t, col], i) => { x.fillStyle = "#" + col; x.fillRect(px, y - 4, 9, 9); x.fillStyle = "#" + C.tinta; x.fillText(t, px + 14, y + 1); px += anchos[i]; });
  }
  const paso = max => { const bruto = max / 5 || 1, p = 10 ** Math.floor(Math.log10(bruto)); return Math.max(1, [1, 2, 5, 10].map(m => m * p).find(v => v >= bruto)); };

  function dona(w, h) {
    const [cv, x] = marco(w, h, "Participación de los técnicos");
    const cx = w / 2, cy = h / 2 + 4, r = Math.min(w, h) * 0.32, parte = activos / N;
    const arco = (a, b, col) => { x.beginPath(); x.arc(cx, cy, r, a, b); x.arc(cx, cy, r * 0.62, b, a, true); x.closePath(); x.fillStyle = "#" + col; x.fill(); };
    const ini = -Math.PI / 2, corte = ini + Math.PI * 2 * parte;
    if (parte < 1) arco(corte, ini + Math.PI * 2, C.gris);
    if (parte > 0) arco(ini, corte, C.verde);
    x.fillStyle = "#" + C.marino; x.font = `300 30px ${FUENTE}`; x.textAlign = "center"; x.fillText(Math.round(parte * 100) + "%", cx, cy - 6);
    x.font = `400 11px ${FUENTE}`; x.fillStyle = "#" + C.tinta; x.fillText("ha comenzado", cx, cy + 18);
    leyenda(x, w, h - 18, [["Han comenzado", C.verde], ["Sin actividad", C.gris]]);
    return cv;
  }
  function columnas(w, h) {
    const [cv, x] = marco(w, h, "Técnicos que ya comenzaron cada curso");
    const iz = 40, ar = 46, ab = h - 78, an = w - iz - 16;
    const max = Math.max(1, ...porCurso.map(c => c.ok + c.go + c.no)), s = paso(max), tope = Math.ceil(max / s) * s;
    x.font = `400 10px ${FUENTE}`;
    for (let v = 0; v <= tope; v += s) {
      const y = ab - (ab - ar) * v / tope;
      x.fillStyle = "#" + C.linea; x.fillRect(iz, y, an, 1);
      x.fillStyle = "#" + C.tinta; x.textAlign = "right"; x.fillText(v, iz - 6, y);
    }
    const cel = an / porCurso.length;
    porCurso.forEach((c, i) => {
      const px = iz + cel * i + cel * 0.22; let y = ab;
      for (const [v, col] of [[c.ok, C.verde], [c.go, C.ambar], [c.no, C.rojo]]) {
        const alto = (ab - ar) * v / tope; y -= alto; x.fillStyle = "#" + col; x.fillRect(px, y, cel * 0.56, alto);
      }
      if (c.ok + c.go + c.no) { x.fillStyle = "#" + C.tinta; x.textAlign = "center"; x.fillText(c.ok + c.go + c.no, px + cel * 0.28, y - 8); }
      x.save(); x.translate(px + cel * 0.4, ab + 10); x.rotate(-Math.PI / 4); x.fillStyle = "#" + C.tinta; x.textAlign = "right"; x.fillText(c.code, 0, 0); x.restore();
    });
    leyenda(x, w, h - 16, [["Aprobados", C.verde], ["En curso", C.ambar], ["Reprobaron", C.rojo]]);
    return cv;
  }
  function barras(w, h, titulo, grupos) {
    const [cv, x] = marco(w, h, titulo);
    x.font = `400 11px ${FUENTE}`;
    const iz = Math.min(150, Math.max(...grupos.map(g => x.measureText(g.nombre).width)) + 22), ar = 44, ab = h - 40, an = w - iz - 58;
    const max = Math.max(...grupos.map(g => g.total)), cel = (ab - ar) / grupos.length, alto = Math.min(22, cel * 0.65);
    grupos.forEach((g, i) => {
      const y = ar + cel * i + (cel - alto) / 2, a = an * g.activos / max, t = an * g.total / max;
      let nombre = g.nombre;
      while (x.measureText(nombre).width > iz - 18 && nombre.length > 4) nombre = nombre.slice(0, -2).trimEnd() + "…";
      x.fillStyle = "#" + C.tinta; x.textAlign = "right"; x.fillText(nombre, iz - 8, y + alto / 2);
      x.fillStyle = "#" + C.gris; x.fillRect(iz, y, t, alto);
      x.fillStyle = "#" + C.verde; x.fillRect(iz, y, a, alto);
      x.fillStyle = "#" + C.tinta; x.textAlign = "left"; x.fillText(`${g.activos}/${g.total}`, iz + t + 6, y + alto / 2);
    });
    leyenda(x, w, h - 16, [["Con actividad", C.verde], ["Sin actividad", C.gris]]);
    return cv;
  }

  // ---------- libro ----------
  const wb = new ExcelJS.Workbook();
  const imagen = (ws, cv, col, fila, w, h) => ws.addImage(wb.addImage({ base64: cv.toDataURL("image/jpeg", 0.92), extension: "jpeg" }), { tl: { col, row: fila }, ext: { width: w, height: h }, editAs: "oneCell" });
  const pixeles = anchos => anchos.reduce((s, a) => s + Math.floor(a * 7 + 5), 0);

  function hoja(nombre, anchos, titulo, bajada, { alto = false, color = C.oscuro } = {}) {
    const ws = wb.addWorksheet(nombre, { properties: { tabColor: argb(color) },
      pageSetup: { orientation: "landscape", paperSize: 1, fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.3, right: 0.3, top: 0.45, bottom: 0.45, header: 0.2, footer: 0.2 } } });
    anchos.forEach((a, i) => ws.getColumn(i + 1).width = a);
    ws.getRow(1).height = alto ? 72 : 48; ws.getRow(2).height = alto ? 30 : 24; ws.getRow(3).height = 8;
    for (let c = 1; c <= anchos.length; c++) ws.getCell(3, c).border = { top: { style: "thick", color: argb(C.ambar) } };
    const w = pixeles(anchos), h = alto ? 136 : 96;
    imagen(ws, encabezado(w, h, titulo, bajada), 0, 0, w, h);
    ws.views = [{ showGridLines: false }];
    return ws;
  }
  function cabecera(ws, fila, nombres) {
    nombres.forEach((n, i) => {
      const c = ws.getCell(fila, i + 1);
      c.value = n; c.font = letra(10, true, "FFFFFF"); c.fill = relleno(C.marino); c.alignment = centro;
      c.border = { left: fino, right: fino, bottom: { style: "medium", color: argb(C.ambar) } };
    });
    ws.getRow(fila).height = 30;
  }
  function dato(ws, fila, col, valor, i, { alin = centro, bold = false, fmt } = {}) {
    const c = ws.getCell(fila, col);
    c.value = valor; c.font = letra(10, bold); c.alignment = alin; c.border = caja;
    if (i % 2) c.fill = relleno(C.banda);
    if (fmt) c.numFmt = fmt;
    return c;
  }
  const pinta = (c, fondo, texto) => { c.fill = relleno(fondo); c.font = letra(10, true, texto); };
  const barraDatos = (ws, ref, color) => ws.addConditionalFormatting({ ref, rules: [{ type: "dataBar", priority: 1, gradient: true, cfvo: [{ type: "num", value: 0 }, { type: "num", value: 1 }], color: argb(color) }] });
  const congelar = (ws, filas, cols) => ws.views = [{ state: "frozen", ySplit: filas, xSplit: cols, showGridLines: false }];

  // Tablero
  const tab = hoja("Tablero", [2, ...Array(15).fill(10.5), 2], "ACADEMIA TÉCNICA · AVANCE DE CURSOS", "Datos al " + fechaTexto, { alto: true, color: C.ambar });
  const kpis = [["TÉCNICOS", N, C.oscuro], ["HAN COMENZADO", activos, C.verde], ["SIN ACTIVIDAD", N - activos, C.ambar],
    ["CURSOS APROBADOS", gente.reduce((s, g) => s + g.aprobados, 0), C.marino], ["REPROBARON", gente.filter(g => g.reprobo).length, C.rojo]];
  kpis.forEach(([rotulo, valor, color], i) => {
    const c0 = 2 + i * 3;
    for (const [fila, v, f] of [[5, rotulo, letra(9, true, C.azul)], [6, valor, letra(34, false, color, "Segoe UI Light")]]) {
      tab.mergeCells(fila, c0, fila, c0 + 2);
      const c = tab.getCell(fila, c0);
      c.value = v; c.font = f; c.alignment = centro; c.fill = relleno("F2F4F8");
      const hueco = { style: "thick", color: argb("FFFFFF") };
      c.border = { left: hueco, right: hueco, ...(fila === 5 ? { top: { style: "thick", color: argb(color) } } : {}) };
    }
  });
  tab.getRow(5).height = 26; tab.getRow(6).height = 52;
  // posiciones: la columna B empieza en 1; cada columna mide 78 px
  imagen(tab, dona(300, 300), 1, 7, 300, 300);
  imagen(tab, columnas(850, 300), 5, 7, 850, 300);
  const altoGrupos = Math.max(320, 90 + agencias.length * 24);
  imagen(tab, barras(555, altoGrupos, "Actividad por agencia", agencias), 1, 24, 555, altoGrupos);
  imagen(tab, barras(555, altoGrupos, "Actividad por empresa", empresas), 8.75, 24, 555, altoGrupos);
  tab.pageSetup.fitToHeight = 1;

  // Por curso
  const cur = hoja("Por curso", [12, 58, 12, 12, 13, 12, 13, 13], "AVANCE POR CURSO", `Sobre ${N} técnicos`);
  cabecera(cur, 4, ["Código", "Curso", "Aprobados", "En curso", "Reprobaron", "Sin iniciar", "% comenzó", "% aprobó"]);
  porCurso.forEach((c, i) => {
    const r = 5 + i;
    dato(cur, r, 1, c.code, i, { bold: true }); dato(cur, r, 2, c.nombre, i, { alin: izq });
    [c.ok, c.go, c.no, c.sin].forEach((v, k) => dato(cur, r, 3 + k, v, i));
    dato(cur, r, 7, c.aplica ? (c.ok + c.go + c.no) / c.aplica : 0, i, { fmt: "0%" });
    dato(cur, r, 8, c.aplica ? c.ok / c.aplica : 0, i, { fmt: "0%" });
  });
  barraDatos(cur, `G5:G${4 + porCurso.length}`, C.ambar); barraDatos(cur, `H5:H${4 + porCurso.length}`, C.verde);
  congelar(cur, 4, 2);

  // Por agencia y empresa
  const grp = hoja("Por agencia y empresa", [40, 12, 15, 15, 17, 15], "AVANCE POR AGENCIA Y EMPRESA", "Cuántos ya comenzaron algún curso");
  let fila = 5;
  for (const [rotulo, lista] of [["Agencia", agencias], ["Empresa", empresas]]) {
    cabecera(grp, fila, [rotulo, "Técnicos", "Con actividad", "Sin actividad", "Cursos aprobados", "% con actividad"]);
    lista.forEach((g, i) => {
      const r = fila + 1 + i;
      dato(grp, r, 1, g.nombre, i, { alin: izq, bold: true });
      [g.total, g.activos, g.total - g.activos, g.aprobados].forEach((v, k) => dato(grp, r, 2 + k, v, i));
      dato(grp, r, 6, g.activos / g.total, i, { fmt: "0%" });
    });
    barraDatos(grp, `F${fila + 1}:F${fila + lista.length}`, C.verde);
    fila += lista.length + 3;
  }

  // Seguimiento
  const aFecha = t => {
    const m = String(t).replace(/[  ]/g, " ").match(/(\d+)-(\d+)-(\d+), (\d+):(\d+) ([ap])/);
    return m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], (+m[4] % 12) + (m[6] === "p" ? 12 : 0), +m[5])) : t || "Nunca";
  };
  const seg = hoja("Seguimiento", [46, 14, 16, 17, 16, 11, 11, 14, 19], "SEGUIMIENTO POR TÉCNICO", "Primero quien reprobó, luego quienes van avanzando y al final quienes no han comenzado");
  cabecera(seg, 4, ["Nombre", "Zona", "Agencia", "Empresa", "Estado", "Aprobados", "En curso", "Avance total", "Última actividad"]);
  gente.forEach((g, i) => {
    const r = 5 + i, est = g.reprobo ? "Reprobó" : g.activo ? "Avanzando" : "Sin actividad";
    dato(seg, r, 1, g.nombre, i, { alin: izq }); dato(seg, r, 2, g.zona, i); dato(seg, r, 3, g.agencia, i); dato(seg, r, 4, g.empresa, i);
    pinta(dato(seg, r, 5, est, i), ...(g.reprobo ? ["F9D5D5", "8E1F1F"] : g.activo ? ["CDEFDD", "11663F"] : ["E5E9F0", "5B6577"]));
    dato(seg, r, 6, g.aprobados, i); dato(seg, r, 7, g.encurso, i); dato(seg, r, 8, g.avance, i, { fmt: "0%" });
    dato(seg, r, 9, aFecha(g.ultima), i, { fmt: "dd-mm-yyyy hh:mm" });
  });
  barraDatos(seg, `H5:H${4 + N}`, C.verde);
  seg.autoFilter = `A4:I${4 + N}`; congelar(seg, 4, 1); seg.pageSetup.printTitlesRow = "4:4";

  // Detalle por curso
  const det = hoja("Detalle por curso", [46, 16, 17, ...cursos.map(() => 11)], "DETALLE POR CURSO", "Aprobado · porcentaje = en curso · Reprobó · – sin iniciar");
  cabecera(det, 4, ["Nombre", "Agencia", "Empresa", ...porCurso.map(c => c.code)]);
  gente.forEach((g, i) => {
    const r = 5 + i;
    dato(det, r, 1, g.nombre, i, { alin: izq }); dato(det, r, 2, g.agencia, i); dato(det, r, 3, g.empresa, i);
    g.est.forEach((e, k) => {
      const v = e === "ok" ? "Aprobado" : e === "no" ? "Reprobó" : e === "na" ? "N/A" : e === "go" ? parseInt(g.f[cursos[k]], 10) / 100 : "–";
      const c = dato(det, r, 4 + k, v, i, { fmt: "0%" });
      if (e === "ok") pinta(c, "CDEFDD", "11663F");
      if (e === "no") pinta(c, "F9D5D5", "8E1F1F");
      if (e === "go") c.fill = relleno("FFEBB8");
    });
  });
  det.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + N, column: 3 + cursos.length } };
  congelar(det, 4, 1); det.pageSetup.printTitlesRow = "4:4";

  // Evaluaciones y preguntas falladas (solo técnicos, sin RUT)
  function lista(nombre, titulo, filas, columnasDef) {
    const ws = hoja(nombre, columnasDef.map(c => c[1]), titulo, "Solo técnicos");
    cabecera(ws, 4, columnasDef.map(c => c[0]));
    const mias = filas.filter(f => f["Nivel"] === "Técnico");
    mias.forEach((f, i) => columnasDef.forEach(([k], j) => {
      const c = dato(ws, 5 + i, j + 1, f[k] ?? "", i, { alin: { vertical: "middle", wrapText: true, indent: 1 } });
      if (k === "Empresa") c.value = limpio(f[k], k);
    }));
    // alto de fila según el texto más largo, para que no se corte
    mias.forEach((f, i) => ws.getRow(5 + i).height = 6 + 15 * Math.max(1, ...columnasDef.map(([k, ancho]) => Math.ceil(String(f[k] ?? "").length / (ancho * 0.95)))));
    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4 + mias.length, column: columnasDef.length } };
    congelar(ws, 4, 1);
  }
  lista("Evaluaciones", "EVALUACIONES RENDIDAS", evaluaciones, [["Nombre", 36], ["Agencia", 16], ["Empresa", 17], ["Curso", 52], ["Mejor nota", 12], ["Aprobado", 11], ["Intentos", 10], ["Último intento", 22]]);
  lista("Preguntas falladas", "PREGUNTAS FALLADAS", fallas, [["Nombre", 32], ["Curso", 34], ["Pregunta", 55], ["Respondió", 40], ["Correcta", 40]]);

  return wb.xlsx.writeBuffer();
}
