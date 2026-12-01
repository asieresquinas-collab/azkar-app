/* eslint-disable */
// ─────────────────────────────────────────────────────────────────────────────
// PRUEBAS DEL ESCÁNER DE GASTOS (app v760)
//
// Asier: «si saco una foto a las dos cosas juntas (el ticket y el papel del datáfono), que lo reconozca bien, lo
// escanee y los separe». Estas pruebas recortan el código DE VERDAD del index.html (el bloque «v760 · ESCÁNER DE
// GASTOS») y lo prueban:
//   1) en Node, con imágenes en grises de mentira: dos papeles → 2, uno → 1, nada claro → 0 (foto entera), un ticket
//      cruzado por una franja negra → 1 (no se parte), un papel torcido → se ve el giro;
//   2) en un Chrome sin ventana (puppeteer de azkar-presupuestos, si está): fotos sintéticas dibujadas en un lienzo
//      (dos rectángulos blancos con «letras» sobre gris) pasan por tratarFoto entero: 2 ficheros JPEG escaneados,
//      blancos y con letra; una foto movida avisa de borrosa; una oscura avisa de oscura.
//   3) que todos los <script> del index.html compilan.
//
// Ejecutar:  node tests/escaner-gastos.test.js
// ─────────────────────────────────────────────────────────────────────────────
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let ok = 0, fallos = 0;
async function prueba(nombre, fn) {
  try { await fn(); console.log('  OK  ' + nombre); ok++; }
  catch (e) { console.log('  ❌  ' + nombre + '\n      → ' + (e && e.message)); fallos++; }
}
function igual(a, b, msg) { if (a !== b) throw new Error((msg || '') + ' (sale ' + JSON.stringify(a) + ', se esperaba ' + JSON.stringify(b) + ')'); }
function si(c, msg) { if (!c) throw new Error(msg); }

// El bloque del escáner, tal cual está en la página
const ini = HTML.indexOf('v760 · ESCÁNER DE GASTOS (inicio)');
const fin = HTML.indexOf('//  v760 · ESCÁNER DE GASTOS (fin)');
if (ini < 0 || fin < 0) { console.log('❌ No encuentro el bloque del escáner en index.html'); process.exit(1); }
const CODIGO = HTML.slice(HTML.indexOf('(function () {', ini), fin);

function cargarEnNode() { const ctx = { window: {}, Math, Float32Array, Uint8ClampedArray, Uint32Array, Int32Array, Uint8Array, Float64Array, Promise }; vm.createContext(ctx); new vm.Script(CODIGO).runInContext(ctx); return ctx.window.AZK_ESCANER; }

// Imagen en grises de mentira: fondo, y rectángulos de papel (con renglones oscuros como letras). Giro opcional.
function imagen(w, h, fondo, papeles) {
  const g = new Uint8ClampedArray(w * h);
  for (let i = 0; i < g.length; i++) g[i] = fondo + ((i * 2654435761) >>> 28);   // un poco de grano
  for (const p of papeles) {
    const co = Math.cos(p.giro || 0), si_ = Math.sin(p.giro || 0);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = x - p.cx, dy = y - p.cy, u = dx * co + dy * si_, v = -dx * si_ + dy * co;
      if (Math.abs(u) > p.w / 2 || Math.abs(v) > p.h / 2) continue;
      let val = 225;
      const fila = Math.floor((v + p.h / 2) / 9);
      if (fila % 2 === 1 && Math.abs(u) < p.w / 2 - 6 && (Math.floor((u + p.w) / 5) % 3) !== 0) val = 40;   // «letras»
      if (p.franja && Math.abs(v - p.franja.v) < p.franja.alto / 2) val = 15;                                // franja negra de lado a lado
      g[y * w + x] = val;
    }
  }
  return g;
}

(async () => {
  console.log('Escáner de gastos (v760)');
  const E = cargarEnNode();

  await prueba('dos papeles separados sobre la mesa → 2 papeles', () => {
    const w = 800, h = 600;
    const r = E.buscarPapeles(imagen(w, h, 90, [{ cx: 230, cy: 300, w: 220, h: 480 }, { cx: 560, cy: 280, w: 180, h: 300 }]), w, h);
    igual(r.papeles.length, 2, 'papeles: ' + r.motivo);
    si(r.papeles[0].cx < r.papeles[1].cx, 'de izquierda a derecha');
    si(Math.abs(r.papeles[0].ancho - 220) < 30 && Math.abs(r.papeles[0].alto - 480) < 30, 'medidas del primero ' + Math.round(r.papeles[0].ancho) + 'x' + Math.round(r.papeles[0].alto));
    si(Math.abs(r.papeles[1].cx - 560) < 15 && Math.abs(r.papeles[1].cy - 280) < 15, 'centro del segundo');
  });
  await prueba('un solo papel → 1', () => {
    const r = E.buscarPapeles(imagen(800, 600, 90, [{ cx: 400, cy: 300, w: 260, h: 520 }]), 800, 600);
    igual(r.papeles.length, 1, r.motivo); igual(r.papeles[0].angulo, 0, 'derecho');
  });
  await prueba('todo claro (folio que llena la foto) → 0: se escanea entera sin recortar', () => {
    const r = E.buscarPapeles(imagen(800, 600, 215, []), 800, 600);
    igual(r.papeles.length, 0, r.motivo);
  });
  await prueba('un ticket cruzado por una franja negra no se parte en dos', () => {
    const r = E.buscarPapeles(imagen(800, 600, 90, [{ cx: 400, cy: 300, w: 240, h: 540, franja: { v: -60, alto: 14 } }]), 800, 600);
    igual(r.papeles.length, 1, r.motivo);
  });
  await prueba('un papel torcido 10° → se ve el giro para enderezarlo', () => {
    const r = E.buscarPapeles(imagen(800, 600, 90, [{ cx: 400, cy: 300, w: 200, h: 480, giro: 10 * Math.PI / 180 }]), 800, 600);
    igual(r.papeles.length, 1, r.motivo);
    const grados = Math.abs(r.papeles[0].angulo) * 180 / Math.PI;
    si(grados > 7 && grados < 13, 'giro visto: ' + grados.toFixed(1) + '°');
    si(Math.abs(r.papeles[0].ancho - 200) < 35 && Math.abs(r.papeles[0].alto - 480) < 35, 'medidas enderezadas ' + Math.round(r.papeles[0].ancho) + 'x' + Math.round(r.papeles[0].alto));
  });
  await prueba('dos papeles pegados (se tocan) → 1, la foto no se parte a lo loco', () => {
    const r = E.buscarPapeles(imagen(800, 600, 90, [{ cx: 300, cy: 300, w: 200, h: 480 }, { cx: 501, cy: 300, w: 200, h: 300 }]), 800, 600);
    igual(r.papeles.length, 1, r.motivo);
  });
  await prueba('el escaneo deja el papel blanco y las letras oscuras aunque haya sombra', () => {
    const w = 400, h = 600, g = imagen(w, h, 90, [{ cx: 200, cy: 300, w: 380, h: 580 }]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = g[y * w + x] * (0.55 + 0.45 * x / w);   // sombra de izquierda a derecha
    const r = E.escanearGrises(g, w, h);
    const papelIzq = r.out[141 * w + 40], papelDer = r.out[141 * w + 360];   // renglón sin letras
    si(papelIzq > 230 && papelDer > 230, 'papel blanco a los dos lados (' + papelIzq + ', ' + papelDer + ')');
    let osc = 0; for (let x = 20; x < 380; x++) if (r.out[(10 + 9 + 4) * w + x] < 90) osc++;
    si(osc > 100, 'letras oscuras: ' + osc);
  });

  // 2) En un Chrome sin ventana, el camino entero (lienzo, recorte, giro, JPEG)
  let puppeteer = null;
  for (const p of ['puppeteer', path.join(__dirname, '..', '..', 'azkar-presupuestos', 'node_modules', 'puppeteer')]) { try { puppeteer = require(p); break; } catch (e) { } }
  if (!puppeteer) console.log('  ⚠️  Sin puppeteer: me salto las pruebas en el navegador');
  else {
    const navegador = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });
    try {
      const pagina = await navegador.newPage();
      await pagina.setContent('<html><body></body></html>');
      await pagina.addScriptTag({ content: CODIGO });
      // Dibuja una foto sintética, la pasa por tratarFoto y devuelve lo que sale (y los JPEG en base64)
      const tratar = (opc) => pagina.evaluate(async (o) => {
        const c = document.createElement('canvas'); c.width = 3000; c.height = 2250; const x = c.getContext('2d');
        x.fillStyle = o.fondo || '#5a5a5a'; x.fillRect(0, 0, c.width, c.height);
        for (const p of o.papeles) {
          x.save(); x.translate(p.cx, p.cy); x.rotate((p.giro || 0) * Math.PI / 180);
          x.fillStyle = p.color || '#f0f0f0'; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          x.fillStyle = '#202020'; x.font = 'bold 34px monospace';
          for (let r = 0; r < Math.floor((p.h - 80) / 48); r++) x.fillText((p.texto || 'TOTAL 60,00 EUR') + ' ' + r, -p.w / 2 + 30, -p.h / 2 + 70 + r * 48);
          x.restore();
        }
        if (o.borroso) { const c2 = document.createElement('canvas'); c2.width = c.width; c2.height = c.height; const y = c2.getContext('2d'); y.filter = 'blur(9px)'; y.drawImage(c, 0, 0); c.getContext('2d').drawImage(c2, 0, 0); }
        if (o.oscuro) { x.fillStyle = 'rgba(0,0,0,0.7)'; x.fillRect(0, 0, c.width, c.height); }
        const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92));
        const r = await window.AZK_ESCANER.tratarFoto(new File([b], 'IMG_0001.jpg', { type: 'image/jpeg' }));
        if (!r) return null;
        const piezas = [];
        for (const f of r.piezas) {
          const bm = await createImageBitmap(f); const k = document.createElement('canvas'); k.width = bm.width; k.height = bm.height; const kx = k.getContext('2d'); kx.drawImage(bm, 0, 0);
          const d = kx.getImageData(0, 0, k.width, k.height).data; let blancos = 0, oscuros = 0, gris = 0;
          for (let i = 0; i < d.length; i += 4) { if (d[i] > 225) blancos++; else if (d[i] < 110) oscuros++; if (Math.abs(d[i] - d[i + 1]) > 3 || Math.abs(d[i] - d[i + 2]) > 3) gris++; }
          const n = d.length / 4;
          const b64 = await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.readAsDataURL(f); });
          piezas.push({ nombre: f.name, tipo: f.type, w: bm.width, h: bm.height, blancos: blancos / n, oscuros: oscuros / n, color: gris / n, b64 });
        }
        return { papeles: r.papeles, avisos: r.avisos, motivo: r.motivo, nitidez: r.medidas.map((m) => Math.round(m.nitidez)), piezas };
      }, opc);

      let ticketPago = null;
      await prueba('[Chrome] ticket + papel del datáfono en una foto → 2 escaneos JPEG, blancos y con letra', async () => {
        const r = await tratar({ papeles: [{ cx: 900, cy: 1120, w: 900, h: 1900 }, { cx: 2200, cy: 1000, w: 700, h: 1100, texto: 'VENTA **** 1234' }] });
        si(r, 'tratarFoto devolvió null'); ticketPago = r;
        if (process.env.ESCANER_GUARDAR) r.piezas.forEach((p) => fs.writeFileSync(path.join(process.env.ESCANER_GUARDAR, p.nombre), Buffer.from(p.b64, 'base64')));   // para mirarlos a ojo
        igual(r.papeles, 2, 'papeles (' + r.motivo + ')'); igual(r.piezas.length, 2);
        igual(r.avisos.length, 0, 'sin avisos: ' + r.avisos.join(' | ') + ' nitidez ' + r.nitidez);
        for (const p of r.piezas) {
          igual(p.tipo, 'image/jpeg'); si(/^IMG_0001-escaneado-\d\.jpg$/.test(p.nombre), p.nombre);
          si(p.blancos > 0.6, p.nombre + ': papel blanco ' + (p.blancos * 100).toFixed(0) + ' %');
          si(p.oscuros > 0.02 && p.oscuros < 0.35, p.nombre + ': letra oscura ' + (p.oscuros * 100).toFixed(1) + ' %');
          si(p.color < 0.01, 'en grises');
          si(Math.max(p.w, p.h) <= 2000, 'a 2000 px como mucho');
        }
        // el ticket (más alto) a la izquierda, recortado a su forma (alargado), el pago a la derecha
        si(ticketPago.piezas[0].h / ticketPago.piezas[0].w > 1.8, 'ticket alargado ' + ticketPago.piezas[0].w + 'x' + ticketPago.piezas[0].h);
        si(ticketPago.piezas[1].h / ticketPago.piezas[1].w > 1.3 && ticketPago.piezas[1].h / ticketPago.piezas[1].w < 1.9, 'pago ' + ticketPago.piezas[1].w + 'x' + ticketPago.piezas[1].h);
      });
      await prueba('[Chrome] un solo ticket torcido 12° → 1 escaneo, enderezado (sin mesa en las esquinas)', async () => {
        const r = await tratar({ papeles: [{ cx: 1500, cy: 1125, w: 800, h: 1800, giro: 12 }] });
        igual(r.papeles, 1, r.motivo); igual(r.piezas.length, 1);
        const p = r.piezas[0];
        si(p.h / p.w > 1.9 && p.h / p.w < 2.6, 'proporción del ticket enderezado ' + p.w + 'x' + p.h);
        si(p.blancos > 0.7, 'casi todo papel: ' + (p.blancos * 100).toFixed(0) + ' %');
      });
      await prueba('[Chrome] foto movida → aviso de borrosa', async () => {
        const r = await tratar({ borroso: true, papeles: [{ cx: 1500, cy: 1125, w: 1000, h: 1900 }] });
        si(r.avisos.some((a) => /borrosa/.test(a)), 'avisos: ' + JSON.stringify(r.avisos) + ' nitidez ' + r.nitidez);
      });
      await prueba('[Chrome] foto oscura → aviso de oscura', async () => {
        const r = await tratar({ oscuro: true, papeles: [{ cx: 1500, cy: 1125, w: 1000, h: 1900 }] });
        si(r.avisos.some((a) => /oscura/.test(a)), 'avisos: ' + JSON.stringify(r.avisos));
      });
      await prueba('[Chrome] lo que no es una foto que se pueda abrir → null (se sube la original)', async () => {
        const r = await pagina.evaluate(async () => window.AZK_ESCANER.tratarFoto(new File([new Uint8Array([1, 2, 3])], 'roto.jpg', { type: 'image/jpeg' })));
        igual(r, null);
      });
      // Los JPEG que salen del móvil valen para la hoja del servidor (backend 2.7.1486), si el repo está al lado
      const back = path.join(__dirname, '..', '..', 'azkar-presupuestos', 'api', 'gastos.js');
      if (ticketPago && fs.existsSync(back)) {
        await prueba('[Chrome + servidor] los dos escaneos caben en la hoja PDF del servidor', async () => {
          const G = require(back);
          const [a, b] = ticketPago.piezas.map((p) => Buffer.from(p.b64, 'base64'));
          const ma = G._medidasJpeg(a); si(ma && ma.w === ticketPago.piezas[0].w && ma.h === ticketPago.piezas[0].h, 'medidas del JPEG ' + JSON.stringify(ma));
          const pdf = G.hojaPdf([a, b]); si(pdf && pdf.indexOf(a) > 0 && pdf.indexOf(b) > 0, 'hoja');
        });
      }
    } finally { await navegador.close(); }
  }

  await prueba('todos los <script> del index.html compilan', () => {
    const re = /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g; let m, i = 0;
    while ((m = re.exec(HTML))) {
      if (/type=["'](?!text\/javascript|module)/i.test(m[1])) continue;
      i++; try { new vm.Script(m[2], { filename: 'bloque' + i }); } catch (e) { throw new Error('bloque ' + i + ': ' + e.message); }
    }
    si(i >= 5, 'solo he revisado ' + i + ' bloques');
  });

  console.log(`\n${ok} bien, ${fallos} mal`);
  process.exit(fallos ? 1 : 0);
})();
