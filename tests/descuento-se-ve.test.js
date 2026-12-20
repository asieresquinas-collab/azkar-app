'use strict';
// ══════════════════════════════════════════════════════════════════════════════════════
//  v767 · EL DESCUENTO DE LAS LÍNEAS SE VE EN EL TOTAL (Asier, 20-dic-2026, Javier 7148)
//  «Le he hecho un 10 % de descuento en algunos artículos y cuando se ha impreso no se ve…
//  si haces un descuento y no lo ven, es como si no hicieras nada.»
//  Se toma la función CA() REAL del fichero y se le pasa una ficha de mentira.
// ══════════════════════════════════════════════════════════════════════════════════════
const fs = require('fs');
const path = require('path');
const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let bien = 0, mal = 0; const c = (n, x, d) => { if (x) { bien++; console.log('  ✅ ' + n); } else { mal++; console.log('  ❌ ' + n + (d ? '  →  ' + d : '')); } };

const i = h.indexOf('\nfunction CA(){');
const mFin = i < 0 ? null : /\r?\n\}\r?\n/.exec(h.slice(i));
if (i < 0 || !mFin) { console.log('❌ no encuentro la función CA()'); process.exit(1); }
const fuenteCA = h.slice(i + 1, i + mFin.index + mFin[0].length);

function el(id, cls) {
  const e = { id: id || '', className: cls || '', textContent: '', style: {}, hijos: [], parentNode: null,
    appendChild(x) { x.parentNode = this; this.hijos.push(x); return x; },
    insertBefore(x, ref) { x.parentNode = this; const k = this.hijos.indexOf(ref); if (k < 0) throw new Error('insertBefore: no es hijo'); this.hijos.splice(k, 0, x); return x; },
    getAttribute() { return null; } };
  return e;
}
// lineas: [{ nombre, u, p, d, fijo }]
function ficha(lineas, promoOn) {
  const porId = {};
  const tots = el('tots');
  const trPromo = el('tr_promo'); trPromo.style.display = 'none';
  ['t_promo', 't_b', 't_i', 't_t', 't_d', 't_s', 'c_tot'].forEach(k => { porId[k] = el(k); });
  porId.tr_promo = trPromo; tots.appendChild(trPromo); tots.appendChild(el('fila_base'));
  const rows = lineas.map((l, n) => {
    const cel = el('t' + n); porId['t' + n] = cel;
    return { id: 'r' + n,
      querySelector(s) { return s === 'input[list="dl"]' ? { value: l.nombre } : null; },
      querySelectorAll() { return [{ value: String(l.u) }, { value: String(l.p) }, { value: String(l.d || 0) }]; },
      getAttribute(a) { return a === 'data-fijo' ? (l.fijo || null) : null; } };
  });
  const document = {
    querySelectorAll(s) { return s === '.cr' ? rows : []; },
    getElementById(id) { if (porId[id]) return porId[id]; const f = tots.hijos.find(x => x.id === id) || tots.hijos.map(x => x.hijos.find(y => y.id === id)).find(Boolean); return f || null; },
    createElement() { return el('', ''); }
  };
  const FM = n => (Math.round(n * 100) / 100).toFixed(2).replace('.', ',') + ' €';
  const run = new Function('document', 'isPromoQuincenal', 'PROMO_CONCEPTOS_EXCLUIDOS', '_cajasConLaPromoFirmada', 'FM', 'calcAbono', 'updateFechaModificacion', fuenteCA + '; CA();');
  const una = () => run(document, () => !!promoOn, ['Cajas/Maletas (max 15kg)'], () => false, FM, () => { }, () => { });
  una();
  const fila = id => tots.hijos.find(x => x.id === id);
  const txt = id => { const e = document.getElementById(id); return e ? e.textContent : null; };
  return { tots, fila, txt, una, document };
}

console.log('\n══ A · EL CASO DE JAVIER: 10 % EN ALGUNAS LÍNEAS ══');
let f = ficha([
  { nombre: 'Servicio base: equipo y vehículo', u: 1, p: 100, d: 0, fijo: 'salida' },
  { nombre: 'Mesa comedor', u: 1, p: 46.74, d: 10 },
  { nombre: 'Sillas comedor', u: 6, p: 13.33, d: 10 },
  { nombre: 'Cajas/Maletas (max 15kg)', u: 25, p: 6.12, d: 0 }
], false);
c('A1 · la fila «Descuento aplicado» se ve', f.fila('tr_promo').style.display === 'flex', f.fila('tr_promo').style.display);
c('A2 · y dice lo que se le ha quitado: 12,67 €', f.txt('t_promo') === '-12,67 €', f.txt('t_promo'));
c('A3 · encima sale «Precio sin descuento» con el importe de antes: 379,72 €', !!f.fila('tr_sindto') && f.fila('tr_sindto').style.display === 'flex' && f.txt('t_sindto') === '379,72 €' && f.fila('tr_sindto').hijos[0].textContent === 'Precio sin descuento', f.txt('t_sindto'));
c('A4 · va justo delante de «Descuento aplicado»', f.tots.hijos.indexOf(f.fila('tr_sindto')) === f.tots.hijos.indexOf(f.fila('tr_promo')) - 1);
c('A5 · la base y el total NO cambian (367,05 y 444,13)', f.txt('t_b') === '367,05 €' && f.txt('t_t') === '444,13 €', f.txt('t_b') + ' / ' + f.txt('t_t'));
f.una();
c('A6 · al volver a calcular no se duplica la fila', f.tots.hijos.filter(x => x.id === 'tr_sindto').length === 1);

console.log('\n══ B · SIN DESCUENTO, NO SALE NADA ══');
f = ficha([{ nombre: 'Servicio base: equipo y vehículo', u: 1, p: 100, d: 0, fijo: 'salida' }, { nombre: 'Sofá tres plazas', u: 1, p: 138.84, d: 0 }], false);
c('B1 · las dos filas escondidas', f.fila('tr_promo').style.display === 'none' && f.fila('tr_sindto').style.display === 'none' && f.txt('t_promo') === '' && f.txt('t_sindto') === '');

console.log('\n══ C · LA PROMO DEL 20 % SIGUE IGUAL, Y SE SUMA A LO DE LAS LÍNEAS ══');
f = ficha([{ nombre: 'Sofá tres plazas', u: 1, p: 100, d: 0 }, { nombre: 'Cajas/Maletas (max 15kg)', u: 10, p: 5, d: 0 }], true);
c('C1 · solo promo: 20,00 € de descuento y 150,00 € sin descuento', f.txt('t_promo') === '-20,00 €' && f.txt('t_sindto') === '150,00 €' && f.txt('t_b') === '130,00 €', [f.txt('t_promo'), f.txt('t_sindto'), f.txt('t_b')].join(' / '));
f = ficha([{ nombre: 'Sofá tres plazas', u: 1, p: 100, d: 10 }], true);
c('C2 · línea al 10 % y promo encima: 10 + 18 = 28,00 €; base 72,00 €', f.txt('t_promo') === '-28,00 €' && f.txt('t_b') === '72,00 €' && f.txt('t_sindto') === '100,00 €', [f.txt('t_promo'), f.txt('t_b'), f.txt('t_sindto')].join(' / '));

console.log('\n══ D · EN EL PAPEL ══');
c('D1 · el PDF quita las dos filas solo si están escondidas (ya no depende de la promo)', /\['#tr_sindto', '#tr_promo'\]\.forEach\(function \(sel\) \{\s*var pe2 = el\.querySelector\(sel\);\s*if \(pe2 && pe2\.style\.display === 'none'\)/.test(h) && !/if \(!isPromoQuincenal\(\)\) \{\s*var pe2/.test(h));
c('D2 · la columna Dto. % sigue escondida en el papel (decisión del 9-ago)', /\.col-dto,\.no-pdf,\.dosp,#promo-quincenal-banner\{display:none!important\}/.test(h));
const _ver = (/var APP_VERSION = 'v(\d+)';/.exec(h) || [])[1];
c('D3 · la misma versión (v767 o posterior) en la app, en version.json y en sw.js', Number(_ver) >= 767 && fs.readFileSync(path.join(__dirname, '..', 'version.json'), 'utf8').indexOf('"version":"v' + _ver + '"') >= 0 && fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8').indexOf('azkar-pwa-v' + _ver + "'") >= 0, 'v' + _ver);
c('D4 · la casilla del descuento a tu medida no sale en el papel', /var pe1b = el\.querySelector\('#dto-medida'\);/.test(h) && /caja\.id = 'dto-medida'; caja\.className = 'no-pdf';/.test(h));

console.log('\n══ E · v768 · DESCUENTO A TU MEDIDA: EL PORCENTAJE QUE ASIER QUIERA ══');
function trozoFn(nombre) {
  const a = h.indexOf('\nfunction ' + nombre + '(');
  const fin = a < 0 ? null : /\r?\n\}\r?\n/.exec(h.slice(a));
  if (a < 0 || !fin) { console.log('❌ no encuentro ' + nombre); process.exit(1); }
  return h.slice(a + 1, a + fin.index + fin[0].length);
}
const fuenteMedida = trozoFn('_lineaFueraDelDescuento') + trozoFn('descuentoAMedida');
function medida(lineas, pctTxt, promoOn) {
  const filas = lineas.map(l => {
    const ns = [{ value: String(l.u) }, { value: String(l.p) }, { value: String(l.d || 0) }];
    return { l, ns,
      querySelector(s) { return s === 'input[list="dl"]' ? { value: l.nombre } : null; },
      querySelectorAll() { return ns; },
      getAttribute(a) { return a === 'data-fijo' ? (l.fijo || null) : a === 'data-2p' ? (l.dp || null) : null; } };
  });
  const msg = { textContent: '' }, inp = { value: pctTxt };
  const win = { _promoManual: !!promoOn, _presupuestoLoading: false, guardado: 0, debouncedAutoSave() { win.guardado++; } };
  let cas = 0;
  const document = { querySelectorAll() { return filas; }, getElementById(id) { return id === 'dto-medida-pct' ? inp : id === 'dto-medida-msg' ? msg : null; } };
  new Function('document', 'window', 'PROMO_CONCEPTOS_EXCLUIDOS', 'isPromoQuincenal', 'actualizarBannerPromo', 'CA', 'avisoPromoSinEfecto', fuenteMedida + '; descuentoAMedida();')(
    document, win, ['Cajas/Maletas (max 15kg)', 'Bultos', 'Hacer cajas', 'Caja perchero', 'Salida', 'Servicio base: equipo y vehículo'], () => !!win._promoManual, () => { }, () => { cas++; }, () => { });
  return { d: filas.map(f => f.ns[2].value), msg: msg.textContent, win, cas };
}
const JAVIER = [
  { nombre: 'Servicio base: equipo y vehículo', u: 1, p: 100, fijo: 'salida' },
  { nombre: 'Mesa comedor', u: 1, p: 46.74 },
  { nombre: 'Sofá tres plazas', u: 1, p: 154.27, d: 5 },
  { nombre: 'Cajas/Maletas (max 15kg)', u: 25, p: 6.12 },
  { nombre: 'Permiso CON señalización', u: 2, p: 90 },
  { nombre: 'Canapé (2º del cambio) — 20% de descuento', u: 1, p: 58.17, d: 20 },
  { nombre: 'Piano', u: 1, p: 200, dp: '1' },
  { nombre: '', u: 0, p: 0 }
];
let r = medida(JAVIER, '10', false);
c('E1 · con 10 se pone el 10 % en los muebles (también en el que llevaba otro descuento)', String(r.d[1]) === '10' && String(r.d[2]) === '10', r.d.join(' | '));
c('E2 · 🛑 la salida, las cajas y los permisos NO se tocan', String(r.d[0]) === '0' && String(r.d[3]) === '0' && String(r.d[4]) === '0', r.d.join(' | '));
c('E3 · ni la línea del cambio (ya lleva su 20 %) ni lo que va entre dos', String(r.d[5]) === '20' && String(r.d[6]) === '0');
c('E4 · se recalcula, se guarda y se dice lo hecho', r.cas === 1 && r.win.guardado === 1 && /10 % puesto en 2 líneas/.test(r.msg) && /Guárdalo/.test(r.msg), r.msg);
r = medida(JAVIER, '12,5', true);
c('E5 · admite coma («12,5») y apaga la promo del 20 % para que no se sumen', String(r.d[1]) === '12.5' && r.win._promoManual === false && /apagado la promo/.test(r.msg), r.d[1] + ' · ' + r.msg);
r = medida(JAVIER.map(l => Object.assign({}, l, { d: l.d || 10 })), '0', false);
c('E6 · con 0 se quita de los muebles y lo demás sigue como estaba', String(r.d[1]) === '0' && String(r.d[2]) === '0' && String(r.d[5]) === '20' && /Descuento quitado de 2/.test(r.msg), r.d.join(' | ') + ' · ' + r.msg);
r = medida(JAVIER, 'abc', true);
c('E7 · sin número (o más de 90) no toca nada y lo dice', String(r.d[1]) === '0' && r.cas === 0 && r.win._promoManual === true && /entre 0 y 90/.test(r.msg) && /entre 0 y 90/.test(medida(JAVIER, '95', false).msg), r.msg);
r = medida([JAVIER[0], JAVIER[3], JAVIER[4]], '10', true);
c('E8 · si solo hay salida, cajas y permisos lo dice y no apaga la promo', /No hay ninguna línea/.test(r.msg) && r.win._promoManual === true, r.msg);
r = medida([{ nombre: 'Hacer cajas', u: 10, p: 4 }, { nombre: 'Cajas hechas', u: 5, p: 6 }, { nombre: 'Bultos', u: 3, p: 8 }, { nombre: 'Caja perchero', u: 2, p: 9 }, { nombre: 'Hacer cajas grandes', u: 2, p: 9 }, { nombre: 'Maletas', u: 2, p: 6 }, { nombre: 'Caja fuerte', u: 1, p: 300 }, { nombre: 'Cajonera', u: 1, p: 30 }], '10', false);
c('E8b · 🛑 v769 · las cajas hechas, hacer cajas, bultos, perchero y maletas NO llevan descuento, se llamen como se llamen', r.d.slice(0, 6).every(x => String(x) === '0'), r.d.join(' | '));
c('E8c · la caja fuerte y la cajonera son muebles: sí lo llevan', String(r.d[6]) === '10' && String(r.d[7]) === '10', r.d.join(' | '));
c('E9 · la casilla se pinta debajo del botón de la promo', /btn\.parentNode\.insertBefore\(caja, btn\.nextSibling\);/.test(h) && /DESCUENTO A TU MEDIDA/.test(h) && /onclick="descuentoAMedida\(\)"/.test(h));
c('E10 · y el descuento sale en grande en el total', /_plab\.textContent = 'DESCUENTO APLICADO'/.test(h) && /promoEl\.style\.fontSize = '19px'/.test(h));

console.log('\n──────────────────────────────\n  ' + bien + ' bien · ' + mal + ' mal\n──────────────────────────────');
process.exit(mal ? 1 : 0);
