'use strict';
// ══════════════════════════════════════════════════════════════════════════════════════
//  v773 · EL PARTE DE GRÚA COBRA HORAS ENTERAS (Asier, 21-dic-2026)
//  «Se cobran horas enteras… si trabajo 3 horas y 10 minutos, le cobro 4.» Antes, de 9:00 a 12:10 salían 1,17 horas
//  adicionales. Se toman las funciones REALES del fichero.
// ══════════════════════════════════════════════════════════════════════════════════════
const fs = require('fs');
const path = require('path');
const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
let bien = 0, mal = 0; const c = (n, x, d) => { if (x) { bien++; console.log('  ✅ ' + n); } else { mal++; console.log('  ❌ ' + n + (d ? '  →  ' + d : '')); } };
const corta = (a, b) => { const i = h.indexOf(a), j = h.indexOf(b, i); if (i < 0 || j < 0) { console.log('❌ no encuentro ' + a); process.exit(1); } return h.slice(i, j); };
const fuente = corta('function _gruaMin(t){', 'function _buildGruaHTML(') + corta('function _gruaActualizarPresupuesto(horas){', 'function calcParteEditPricing()');

function mundo(tramos, conLinea) {
  const w = { avisos: [], guardados: 0, recalculos: 0 };
  const filas = tramos.map(t => ({ querySelectorAll: () => [{ value: t[0] }, { value: t[1] }] }));
  const els = { 'grua-total-horas': { textContent: '' }, 'grua-cuenta': { textContent: '' } };
  const uds = { value: '0' };
  const filaHora = { querySelector: () => ({ value: 'Grúa hora adicional' }), querySelectorAll: () => [uds] };
  const filaOtra = { querySelector: () => ({ value: 'Servicio base: equipo y vehículo' }), querySelectorAll: () => [{ value: '1' }] };
  const document = { getElementById: (id) => els[id] || null, querySelectorAll: (sel) => (/grua-tramos/.test(sel) ? filas : (conLinea === false ? [filaOtra] : [filaOtra, filaHora])) };
  const window = {};
  const f = new Function('document', 'window', 'CA', 'saveNow', 'showSyncStatus', fuente + '\nreturn { gruaCalcHoras: gruaCalcHoras, gruaCuenta: gruaCuenta, actualizar: _gruaActualizarPresupuesto };')(document, window, () => { w.recalculos++; }, () => { w.guardados++; }, (m) => w.avisos.push(m));
  return Object.assign(w, f, { els, uds, window });
}

console.log('\n══ A · LA CUENTA ══');
let m = mundo([]);
const k = (min) => { const r = m.gruaCuenta(min); return r.cobradas + '/' + r.extra; };
c('A1 · 🛑 3 horas y 10 minutos se cobran como 4: 2 adicionales', k(190) === '4/2', k(190));
c('A2 · 🛑 un minuto de más ya es otra hora entera', k(181) === '4/2' && k(180) === '3/1' && k(121) === '3/1');
c('A3 · 🛑 el mínimo es el mínimo: hasta 2 horas, ninguna adicional', k(120) === '2/0' && k(60) === '1/0' && k(20) === '1/0');
c('A4 · de 9 a 6 de la tarde son 9: 7 adicionales', k(540) === '9/7');
c('A5 · 🛑 nunca decimales ni negativos', [1, 59, 61, 119, 190, 250, 487].every(x => { const r = m.gruaCuenta(x); return r.extra >= 0 && r.extra === Math.floor(r.extra); }));
c('A6 · lo dice en cristiano', /Se cobran horas enteras: 4\. Entran 2 en la tarifa: 2 horas adicionales\./.test(m.gruaCuenta(190).texto) && m.gruaCuenta(190).trabajado === '3 h 10 min' && /1 hora adicional\./.test(m.gruaCuenta(180).texto) && /ninguna hora adicional/.test(m.gruaCuenta(100).texto));

console.log('\n══ B · EN LA VENTANA DEL PARTE DE GRÚA ══');
m = mundo([['09:00', '12:10']]);
m.gruaCalcHoras();
c('B1 · con «de 9:00 a 12:10» enseña lo trabajado y lo que se cobra', m.els['grua-total-horas'].textContent === '3 h 10 min' && /Se cobran horas enteras: 4/.test(m.els['grua-cuenta'].textContent) && m.window._gruaMinutos === 190);
m.actualizar(m.window._gruaHoras);
c('B2 · 🛑 y al presupuesto van 2 horas adicionales, no 1,17', m.uds.value === 2 || m.uds.value === '2', String(m.uds.value));
c('B3 · se recalcula, se guarda y se avisa', m.recalculos === 1 && m.guardados === 1 && /2 horas adicionales/.test(m.avisos[0] || ''));
m = mundo([['09:00', '11:00'], ['12:00', '13:20']]);
m.gruaCalcHoras(); m.actualizar(m.window._gruaHoras);
c('B4 · con dos tramos (parando a comer) se suman: 3 h 20 min → 4 → 2 adicionales', m.els['grua-total-horas'].textContent === '3 h 20 min' && Number(m.uds.value) === 2);
m = mundo([['09:00', '10:30']]);
m.gruaCalcHoras(); m.actualizar(m.window._gruaHoras);
c('B5 · sin pasarse del mínimo, la línea se queda a 0', Number(m.uds.value) === 0);
m = mundo([['09:00', '12:10']], false);
m.gruaCalcHoras(); m.actualizar(m.window._gruaHoras);
c('B6 · si el presupuesto no lleva la línea de la hora adicional, lo dice con las horas enteras', /Horas extra calculadas: 2 h/.test(m.avisos[0] || ''), m.avisos[0]);

console.log('\n══ C · A LA VISTA ══');
c('C1 · en el apartado de las horas del parte hay un botón que lleva a poner «de qué hora a qué hora»', /id='btn-parte-grua-horas'/.test(h) && /onclick='abrirParteGrua\(\)' id='btn-parte-grua-horas'/.test(h));
c('C2 · y el papel que se firma lleva la cuenta', /gruaCuenta\(window\._gruaMinutos\|\|0\)\)/.test(h) && /cuenta\.texto/.test(h));
const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8'), vj = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'version.json'), 'utf8'));
const v = (/var APP_VERSION = '(v\d+)';/.exec(h) || [])[1];
c('C3 · la app, el service worker y version.json dicen la misma versión (v773 o posterior)', !!v && Number(v.slice(1)) >= 773 && sw.includes("'azkar-pwa-" + v + "'") && vj.version === v, v);

console.log('\n──────────────────────────────────────────────\n  ' + bien + ' bien · ' + mal + ' mal\n──────────────────────────────────────────────');
process.exit(mal ? 1 : 0);
