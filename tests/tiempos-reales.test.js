/* eslint-disable */
// ─────────────────────────────────────────────────────────────────────────────
//  TIEMPOS REALES EN LA APP: UN TIEMPO PARA CADA LÍNEA Y EL FACTOR DE LOS PARTES (app v732)  ·  node tests/tiempos-reales.test.js
//
//  Asier, 25-oct-2026, 8:20: «que los tiempos de la app sean tiempos reales como los que vamos a poner ahora, contando todo».
//    A · la tabla de la app es la misma que la del servidor
//    B · lo que no está en la tabla lleva su tiempo (puertas, cajas, familia, medio) — el trozo DE VERDAD del index.html
//    C · las filas se rellenan con él, y el total se corrige con el factor medido en los partes (config/tiempos_reales)
// ─────────────────────────────────────────────────────────────────────────────
const fs = require('fs'), path = require('path'), vm = require('vm');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let ok = 0, mal = 0;
function t(n, x, d) { if (x) { ok++; console.log('  OK  ' + n); } else { mal++; console.log('  ❌  ' + n + (d ? '\n      → ' + d : '')); } }
const J = JSON.stringify;
const i = HTML.indexOf('/* TIEMPOS-MUEBLES · INICIO'), j = HTML.indexOf('function TL_LOOKUP(inp)', i);
const ctx = { console, setInterval: () => 0 }; ctx.window = ctx;
vm.createContext(ctx); vm.runInContext(HTML.slice(i, j), ctx);

const M = ctx.TiemposMuebles, e = ctx.tiempoEstimadoApp;
console.log('\n══ A · LA MISMA TABLA QUE EL SERVIDOR ══');
const SRV = path.join(__dirname, '../../azkar-presupuestos/api/tiempos-muebles.js'), trozo = s => (s.replace(/\r\n/g, '\n').match(/\/\* TIEMPOS-MUEBLES · INICIO[\s\S]*?TIEMPOS-MUEBLES · FIN \*\//) || [''])[0];
if (fs.existsSync(SRV)) t('A1 · 🛑 el trozo de los tiempos es idéntico al del servidor', trozo(HTML).length > 5000 && trozo(HTML) === trozo(fs.readFileSync(SRV, 'utf8')));
else t('A1 · (sin el servidor a mano: no se compara)', true);
t('A2 · están los armarios por puertas, la mesilla y la cama estructura', M.TABLA['Armario 3 puertas'] && M.TABLA['Mesilla'] && M.TABLA['Cama estructura'] && Object.keys(M.TABLA).length > 180);

console.log('\n══ B · UN TIEMPO PARA CADA COSA ══');
t('B1 · 🛑 el colchón, lo de Asier: entre dos, 8 y 8', e('colchon 90,140').antes === 8 && e('colchon 90,140').despues === 8 && e('colchon 90,140').personas === 2);
t('B2 · los nombres de la 7063, cada uno lo suyo y ninguno 10', J(['Nevera 200', 'colchon 90,140', 'Somier', 'cama metalica estructura', 'Comoda', 'Sofá  chaisse longue 250', 'Armario 1 módulo cocina'].map(x => e(x).total)) === '[28,16,15,35,25,40,48]');
t('B3 · con el piso y el ascensor de la ficha cambia', e('Nevera', { rec: { asc: 'no', piso: 5 }, ent: { asc: 'no', piso: 5 } }).total === 50);
t('B4 · lo que no se parece a nada: el tiempo medio, y nunca cero; un servicio, cero', e('Trituradora').como === 'medio' && ['Corchos de pared', 'Taquillas', 'Fichero', 'Calefactor', 'Patinetes', 'Colgador'].every(x => e(x).total > 0) && e('vehiculo adicional').total === 0);
t('B5 · vacío → nada', e('') === null);

console.log('\n══ C · LAS FILAS Y EL TOTAL ══');
const fila = (c, u, tm, mano) => { const at = { 'data-mano': mano ? '1' : '' }, ti = { value: tm || '', getAttribute: k => at[k] || '' }, tl = { textContent: '' }; return { ti, tl, querySelector: s => s === '.tiempo-input' ? ti : (s === '.tm-linea' ? tl : { value: c }), querySelectorAll: () => [{ value: u }] }; };
const EL = {}, el = (id, v, a) => { EL[id] = { value: v || '', textContent: '', getAttribute: () => a || '' }; };
['f_rec', 'f_ent', 'f_obs', 'tiempo-total-valor', 'tiempo-bruto-valor', 'tiempo-desglose'].forEach(x => el(x)); el('f_rec_pta', '3º'); el('f_ent_pta', '3º'); el('asc_rec', '', 'si'); el('asc_ent', '', 'si'); el('num-operarios', '2'); el('t_distancia', 'bilbao');
let FILAS = []; ctx.TIEMPOS_TRANSPORTE = { bilbao: 30 }; ctx.document = { activeElement: null, getElementById: id => EL[id] || null, querySelectorAll: () => FILAS };
const a1 = HTML.indexOf('function CT(){'), a2 = HTML.indexOf('// v109: Auto-actualizar fecha', a1); vm.runInContext(HTML.slice(a1, a2), ctx);
FILAS = [fila('Desplazamiento (35.5 km)', '36'), fila('Colchón', '2'), fila('Nevera', '1', '45', true)]; ctx._kmMin = 32; ctx.CT();
t('C1 · 🛑 el desplazamiento lleva el viaje de la recogida a la entrega', FILAS[0].ti.value == 32 && /viaje/.test(FILAS[0].tl.textContent), String(FILAS[0].ti.value));
t('C1b · dos colchones, 32 min entre dos; lo escrito a mano no se toca', FILAS[1].ti.value == 16 && /8 recoger\n8 entregar\n× 2 = 32 min/.test(FILAS[1].tl.textContent) && FILAS[2].ti.value === '45', FILAS[1].tl.textContent);
t('C1c · el total: 32 + 45 de trabajo y 32 de viaje', EL['tiempo-total-valor'].textContent === '1h 49min' && /Viaje de la recogida a la entrega: 32 min/.test(EL['tiempo-desglose'].textContent), EL['tiempo-total-valor'].textContent + ' · ' + EL['tiempo-desglose'].textContent);
EL['num-operarios'].value = '1'; ctx.CT(); t('C1d · 🛑 uno solo tarda el doble («16 en recoger y 16 en entregar»)', EL['tiempo-total-valor'].textContent === '3h 6min', EL['tiempo-total-valor'].textContent);
EL['num-operarios'].value = '2'; EL['asc_rec'] = { getAttribute: () => 'no' }; EL['f_rec_pta'].value = '5º'; ctx.CT(); t('C1e · al cambiar el piso o el ascensor cambian los minutos', FILAS[1].ti.value > 18 && FILAS[2].ti.value === '45', String(FILAS[1].ti.value));
ctx._kmMin = 0; EL['tiempo-desglose'].textContent = ''; FILAS = [fila('Colchón', '2')]; ctx.CT(); t('C1f · sin ruta todavía, el transporte va a ojo y se dice', /a ojo/.test(EL['tiempo-desglose'].textContent));
// v780 · «eso estaba a 0 y he tenido que poner yo un 1»
const dv = fila('Desplazamiento (35.5 km)', '36'); dv.ti.removeAttribute = () => {}; FILAS = [dv, fila('Colchón', '2')]; ctx._kmMin = 0; ctx.CT();
t('C1g · 🛑 al abrir una ficha guardada, el viaje ya sale (a ojo por sus km) y suma en el total', dv.ti.value == 33 && /a ojo/.test(dv.tl.textContent) && /Viaje de la recogida a la entrega \(a ojo por los km\): 33 min/.test(EL['tiempo-desglose'].textContent), dv.ti.value + ' · ' + EL['tiempo-desglose'].textContent);
const d1 = fila('Desplazamiento (35.5 km)', '36', '1', true); d1.ti.removeAttribute = () => { d1.ti.getAttribute = () => ''; }; FILAS = [d1]; ctx._kmMin = 32; ctx.CT();
t('C1h · 🛑 un «1» puesto a mano para 36 km no tapa el viaje de verdad', d1.ti.value == 32, String(d1.ti.value));
const d2 = fila('Desplazamiento (35.5 km)', '36', '50', true); FILAS = [d2]; ctx.CT(); t('C1i · pero 50 a mano (hay atasco) se respeta', d2.ti.value === '50');
{ const v1 = fila('Impresora grande de suelo (HP)', '1'), v2 = fila('Monitores', '4'); FILAS = [v1, v2]; v1.ti.value = ''; v2.ti.value = ''; ctx.document.hidden = false; const h = ctx._ttRepasaVacios();
  t('C1j · 🛑 si una línea se queda sin minutos, se calcula sola', h === true && v1.ti.value > 0 && v2.ti.value > 0 && ctx._ttRepasaVacios() === false, v1.ti.value + ' · ' + v2.ti.value); }
t('C2 · los km de otra ficha no se quedan', /window\._kmMin = 0;/.test(HTML));
t('C3 · el total del servicio va × el factor de los partes reales, y se dice', /var tiempoTrabajoReal=Math\.ceil\(totalMin\*_fReal\/ops\);/.test(HTML) && /según los partes reales/.test(HTML) && /aún sin partes para corregir/.test(HTML));
t('C4 · el factor se lee de config/tiempos_reales al conectar la nube', /window\._fb\.doc\(window\._fb\.db,'config','tiempos_reales'\)/.test(HTML) && /try \{ _ttCargarFactor\(\); \} catch \(e\) \{\}/.test(HTML));
ctx.window._tiemposReales = null; t('C5 · sin factor, 1', ctx._ttFactor() === 1);
ctx.window._tiemposReales = { factor: 2.3 }; t('C6 · con factor, el factor', ctx._ttFactor() === 2.3);
console.log('\n══ D · AL ABRIR UNA FICHA ══');
t('D1 · el 10 viejo no vale; lo que alguien subió antes, sí (era de una persona: 90 = 45 entre dos)', M.deFila({ c: 'Nevera 200', tm: '10' }).total === 28 && !M.deFila({ c: 'Nevera 200', tm: '10' }).a_mano && M.deFila({ c: 'Nevera', tm: '90' }).total === 45 && M.deFila({ c: 'Nevera', tm: '90' }).a_mano);
t('D2 · lo puesto a mano se guarda como suyo y lo automático como automático', /\? '1' : 'a'/.test(HTML) && /\?"1":"a"/.test(HTML) && (HTML.match(/r\.tmm ?\|\| ?''\)/g) || []).length === 3);
t('D3 · el encaje enseña los tramos del día', /function _encTramos/.test(HTML) && /_encJuntos\(d && d\.juntos\)/.test(HTML));
console.log('\n' + (mal ? '❌ ' : '✅ ') + ok + ' bien, ' + mal + ' mal');
process.exit(mal ? 1 : 0);
