/* eslint-disable */
// ──────────────────────────────────────────────────────────────────────────────────────────────────
//  AZKARIN MANDA EL PDF SOLO CON EL TOTAL APROBADO (app v765)  ·  node tests/envio-con-total-aprobado.test.js
//
//  13-12-2026 · Codex (Sala #329): el PDF que manda Azkarin sale de lo que hay en pantalla. Si la ficha ya estaba abierta y alguien
//  cambió un precio sin guardar, el importe no es el que Asier acaba de aprobar. Aquí se aprieta DE VERDAD el trozo del index.html
//  (CA, FM y _totalDistintoDelAprobado) con una pantalla de mentira:
//    A · la ficha abierta con el precio de siempre → se manda
//    B · la ficha abierta con un precio editado sin guardar → NO se manda, y dice los dos importes
//    C · un servidor viejo (sin total aprobado) no frena nada
// ──────────────────────────────────────────────────────────────────────────────────────────────────
const fs = require('fs'), path = require('path'), vm = require('vm');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const trozo = (ini, fin) => { const a = HTML.indexOf(ini); const b = HTML.indexOf(fin, a); if (a < 0 || b < 0) throw new Error('no encuentro ' + ini); return HTML.slice(a, b); };
const FMsrc = trozo('function FM(n){', '\n');
const CAsrc = trozo('function CA(){', '// v693');
const GUARDsrc = trozo('function _leerEuros(txt){', 'function calcAbono(){');
const PANTALLA_SRC = trozo("var _parado = _totalDistintoDelAprobado(data.datos.total_aprobado_con_iva);", 'await PA();');

let ok = 0, mal = 0;
function t(nombre, fn) { try { fn(); ok++; console.log('  OK  ' + nombre); } catch (e) { mal++; console.log('  ❌  ' + nombre + '\n      → ' + (e && e.message)); } }
function cierto(x, q) { if (!x) throw new Error(q || 'no se cumple'); }

// Una ficha en pantalla: filas .cr con nombre, unidades, precio y descuento; y los totales t_b, t_i, t_t…
function pantalla(filas) {
  const els = {};
  const el = (id) => (els[id] = els[id] || { id, textContent: '', style: {}, value: '' });
  const rows = filas.map((f, i) => ({
    id: 'r' + i,
    getAttribute: () => null,
    querySelector: (q) => (q === 'input[list="dl"]' ? { value: f.c } : null),
    querySelectorAll: () => [{ value: String(f.u) }, { value: String(f.p) }, { value: String(f.d || 0) }],
  }));
  const document = { querySelectorAll: (q) => (q === '.cr' ? rows : []), getElementById: (id) => el(id) };
  const ctx = { document, isPromoQuincenal: () => false, PROMO_CONCEPTOS_EXCLUIDOS: [], _cajasConLaPromoFirmada: () => false, calcAbono: () => {}, updateFechaModificacion: () => {}, console };
  vm.createContext(ctx);
  vm.runInContext(FMsrc + '\n' + CAsrc + '\n' + GUARDsrc, ctx);
  return ctx;
}
const FILAS = [{ c: 'Servicio base: equipo y vehículo', u: 1, p: 190 }, { c: 'Permiso CON señalización', u: 1, p: 100 }, { c: 'vehiculo adicional', u: 1, p: 100 }, { c: 'personal para carga y descarga', u: 2, p: 80 }];

t('el envío de Azkarin pasa por la comprobación antes de PA()', () => {
  cierto(/if \(_parado\) \{ addMsg\('bot', _parado\);.*return; \}/.test(PANTALLA_SRC), 'no se para antes de PA()');
});
t('A · ficha abierta con el precio de siempre: se manda', () => {
  const c = pantalla(FILAS);
  cierto(c._totalDistintoDelAprobado(665.5) === '', 'la paró: ' + c._totalDistintoDelAprobado(665.5));
});
t('B · ficha abierta con un precio editado SIN GUARDAR: NO se manda y dice los dos importes', () => {
  const c = pantalla(FILAS.map((f) => (f.c === 'vehiculo adicional' ? { ...f, p: 150 } : f)));
  const m = c._totalDistintoDelAprobado(665.5);
  cierto(/^⛔ No lo he mandado: en pantalla la ficha suma 726,00 € y lo aprobado es 665,50 € \(con IVA\)/.test(m), m);
});
t('C · un servidor viejo (sin total aprobado) no frena nada', () => {
  const c = pantalla(FILAS.map((f) => ({ ...f, p: f.p * 2 })));
  cierto(c._totalDistintoDelAprobado(undefined) === '' && c._totalDistintoDelAprobado(null) === '', 'frenó sin dato');
});
t('lee el total con miles y con coma («1.250,50 €»)', () => {
  const c = pantalla(FILAS);
  cierto(c._leerEuros('1.250,50 €') === 1250.5 && c._leerEuros('665,50 €') === 665.5, 'lectura mal');
});

console.log('\n' + (mal ? '❌ ' : '✅ ') + ok + ' bien, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
