'use strict';
// ══════════════════════════════════════════════════════════════════════════════════════
//  v772 · TECLEAR EN LA REFERENCIA DE UNA FICHA ABIERTA NO CREA OTRA FICHA (Asier, 21-dic-2026)
//  La 7010-B no se podía facturar: la señal y la firma estaban en «7010-B-», y en la nube había además «7010-B-71» y
//  «7010-B-7150». El guardado automático usaba como nombre de la ficha lo que hubiera en la casilla de la referencia.
//  Se toman las funciones REALES del fichero y se les pone una pantalla de mentira.
// ══════════════════════════════════════════════════════════════════════════════════════
const fs = require('fs');
const path = require('path');
const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
let bien = 0, mal = 0; const c = (n, x, d) => { if (x) { bien++; console.log('  ✅ ' + n); } else { mal++; console.log('  ❌ ' + n + (d ? '  →  ' + d : '')); } };

const i0 = h.indexOf('window._refTocadaAMano = null;'), i1 = h.indexOf('\n}\n', h.indexOf('function refAlSalir() {')) + 3;
if (i0 < 0 || i1 < i0) { console.log('❌ no encuentro las funciones de la referencia'); process.exit(1); }
function mundo(abierta, enCasilla) {
  const w = { avisos: [], sy: 0 };
  const window = { _currentPresupuestoRef: abierta || null, _presupuestoLoading: false };
  const inp = { value: enCasilla === undefined ? (abierta || '') : enCasilla };
  const f = new Function('window', 'document', 'SY', 'showSyncStatus', h.slice(i0, i1) + '\nreturn { refParaGuardar: refParaGuardar, refAlTeclear: refAlTeclear, refAlSalir: refAlSalir };')
    (window, { getElementById: (id) => (id === 'f_ref' ? inp : null) }, () => { w.sy++; }, (m) => w.avisos.push(m));
  return Object.assign(w, f, { window, inp });
}

console.log('\n══ A · CON UNA FICHA ABIERTA ══');
let m = mundo('7010-B');
m.inp.value = '7010-B-'; m.refAlTeclear({ isTrusted: true });
c('A1 · 🛑 teclear un guion de más NO cambia a qué ficha se guarda: sigue siendo la 7010-B', m.refParaGuardar(m.inp.value) === '7010-B', m.refParaGuardar(m.inp.value));
m.inp.value = '7010-B-71'; m.refAlTeclear({ isTrusted: true });
m.inp.value = '7010-B-7150'; m.refAlTeclear({ isTrusted: true });
c('A2 · 🛑 ni «7010-B-71» ni «7010-B-7150» nacen como fichas', m.refParaGuardar('7010-B-71') === '7010-B' && m.refParaGuardar('7010-B-7150') === '7010-B');
m.refAlSalir();
c('A3 · 🛑 al salir de la casilla, la referencia vuelve a ser la de la ficha abierta', m.inp.value === '7010-B' && m.sy === 1);
c('A4 · y se dice por qué, y que para otro presupuesto está «Duplicar»', m.avisos.length === 1 && /sigue siendo la 7010-B/.test(m.avisos[0]) && /Duplicar presupuesto/.test(m.avisos[0]));
m = mundo('6557'); m.inp.value = '655'; m.refAlTeclear({ isTrusted: true });
c('A5 · borrar un número tampoco guarda en otra ficha (la 655 podría ser de otro cliente)', m.refParaGuardar('655') === '6557');
m = mundo('6557'); m.inp.value = '6557'; m.refAlTeclear({ isTrusted: true }); m.refAlSalir();
c('A6 · si al final queda igual, no se avisa de nada', m.avisos.length === 0 && m.inp.value === '6557');

console.log('\n══ B · LO QUE NO SE TOCA ══');
m = mundo(null, '');
m.inp.value = '7200'; m.refAlTeclear({ isTrusted: true });
c('B1 · 🛑 una ficha NUEVA (sin abrir ninguna) se numera con lo que se escribe, como siempre', m.refParaGuardar('7200') === '7200' && m.window._refTocadaAMano === null);
m.refAlSalir();
c('B2 · y al salir no se le cambia nada', m.inp.value === '7200' && m.avisos.length === 0);
m = mundo('7010-B');
c('B3 · 🛑 si nadie ha tecleado, se guarda lo que diga la casilla (abrir otra ficha no pasa por aquí)', m.refParaGuardar('6557') === '6557');
m.inp.value = '6557'; m.refAlTeclear({ isTrusted: false });
c('B4 · 🛑 lo que escribe el programa no cuenta como tecleado', m.refParaGuardar('6557') === '6557');
m = mundo('7010-B'); m.inp.value = '7010-B-'; m.refAlTeclear({ isTrusted: true });
m.window._currentPresupuestoRef = '6557'; m.inp.value = '6557';
c('B5 · 🛑 si después se abre OTRA ficha, lo tecleado en la anterior ya no manda', m.refParaGuardar('6557') === '6557' && m.refParaGuardar('6557-X') === '6557-X');
m.refAlSalir();
c('B6 · ni se le cambia la referencia a la nueva', m.inp.value === '6557' && m.avisos.length === 0);
m = mundo('7010-B'); m.window._presupuestoLoading = true; m.inp.value = '6557'; m.refAlTeclear({ isTrusted: true });
c('B7 · mientras se está cargando una ficha, tampoco cuenta', m.refParaGuardar('6557') === '6557');

console.log('\n══ C · EL GUARDADO LO USA ══');
const k = h.indexOf('  function saveNow() {'), trozo = h.slice(k, k + 2600);
c('C1 · 🛑 el guardado automático pregunta a qué ficha va, no usa la casilla a ciegas', /const _idGuardar = refParaGuardar\(ref\.value\);/.test(trozo) && /data\.id = _idGuardar;/.test(trozo) && !/data\.id = ref\.value;/.test(trozo));
c('C2 · y si lo tecleado no vale, la ficha se guarda con su referencia de siempre', /if \(_idGuardar !== ref\.value\) data\.f_ref = _idGuardar;/.test(trozo));
c('C3 · la casilla tiene puestas las dos escuchas', /addEventListener\('input', refAlTeclear\)/.test(h) && /addEventListener\('blur', refAlSalir\)/.test(h));
const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8'), vj = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'version.json'), 'utf8'));
const v = (/var APP_VERSION = '(v\d+)';/.exec(h) || [])[1];
c('C4 · la app, el service worker y version.json dicen la misma versión (v772 o posterior)', !!v && Number(v.slice(1)) >= 772 && sw.includes("'azkar-pwa-" + v + "'") && vj.version === v, v);

console.log('\n──────────────────────────────────────────────\n  ' + bien + ' bien · ' + mal + ' mal\n──────────────────────────────────────────────');
process.exit(mal ? 1 : 0);
