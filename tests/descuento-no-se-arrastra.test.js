'use strict';
// ══════════════════════════════════════════════════════════════════════════════════════
//  v774 · EL DESCUENTO A TU MEDIDA NO SE ARRASTRA DE UNA FICHA A OTRA (Asier, 21-dic-2026)
//  Abrió la ficha de Decathlon tras poner un 10 % en otra y vio «10 %» y «✓ 10 % puesto en 32 líneas»: creyó que al abrir
//  un cliente se le cambiaba el precio. 🛑 LO QUE PROTEGE: al abrir o vaciar una ficha la casilla y el aviso quedan en blanco,
//  y eso no toca ninguna línea ni guarda nada; el descuento solo se aplica al pulsar el botón.
// ══════════════════════════════════════════════════════════════════════════════════════
const fs = require('fs');
const path = require('path');
const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
let bien = 0, mal = 0; const c = (n, x, d) => { if (x) { bien++; console.log('  ✅ ' + n); } else { mal++; console.log('  ❌ ' + n + (d ? '  →  ' + d : '')); } };
const corta = (a, b) => { const i = h.indexOf(a), j = h.indexOf(b, i); if (i < 0 || j < 0) { console.log('❌ no encuentro ' + a); process.exit(1); } return h.slice(i, j); };
const fuente = corta('function _limpiarDtoMedida() {', 'function descuentoAMedida() {');

console.log('\n══ A · AL ABRIR OTRA FICHA ══');
const els = { 'dto-medida-pct': { value: '10' }, 'dto-medida-msg': { textContent: '✓ 10 % puesto en 32 líneas' } };
let tocado = 0;
const document = { getElementById: (id) => els[id] || null, querySelectorAll: () => { tocado++; return []; } };
const limpiar = new Function('document', 'CA', 'saveNow', fuente + '\nreturn _limpiarDtoMedida;')(document, () => { tocado++; }, () => { tocado++; });
limpiar();
c('A1 · 🛑 la casilla del porcentaje queda vacía', els['dto-medida-pct'].value === '');
c('A2 · 🛑 y el aviso de «puesto en 32 líneas» desaparece', els['dto-medida-msg'].textContent === '');
c('A3 · 🛑 sin tocar ninguna línea, sin recalcular y sin guardar', tocado === 0);
const vacio = new Function('document', fuente + '\nreturn _limpiarDtoMedida;')({ getElementById: () => null });
let rompe = false; try { vacio(); } catch (e) { rompe = true; }
c('A4 · si la casilla aún no existe, no rompe', !rompe);

console.log('\n══ B · ENCHUFADO ══');
c('B1 · al cargar una ficha', /async function loadPresupuesto\(id\) \{\n  _limpiarDtoMedida\(\);/.test(h));
c('B2 · al dejar la ficha en blanco (cliente nuevo o «limpiar»)', /function dejarLaFichaEnBlanco\(\)\{\n  _limpiarDtoMedida\(\);/.test(h));
c('B3 · 🛑 el descuento solo se aplica desde el botón', (h.match(/descuentoAMedida\(\)/g) || []).length === 2 && /onclick="descuentoAMedida\(\)"/.test(h));
const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8'), vj = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'version.json'), 'utf8'));
const v = (/var APP_VERSION = '(v\d+)';/.exec(h) || [])[1];
c('B4 · la app, el service worker y version.json dicen la misma versión (v774 o posterior)', !!v && Number(v.slice(1)) >= 774 && sw.includes("'azkar-pwa-" + v + "'") && vj.version === v, v);

console.log('\n──────────────────────────────────────────────\n  ' + bien + ' bien · ' + mal + ' mal\n──────────────────────────────────────────────');
process.exit(mal ? 1 : 0);
