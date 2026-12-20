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
c('D3 · versión v767 en la app, en version.json y en sw.js', /var APP_VERSION = 'v767';/.test(h) && /"version":"v767"/.test(fs.readFileSync(path.join(__dirname, '..', 'version.json'), 'utf8')) && /azkar-pwa-v767/.test(fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8')));

console.log('\n──────────────────────────────\n  ' + bien + ' bien · ' + mal + ' mal\n──────────────────────────────');
process.exit(mal ? 1 : 0);
