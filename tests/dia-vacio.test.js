/* eslint-disable */
// ─────────────────────────────────────────────────────────────────────────────
//  EL DÍA VACÍO, EN LA CAJA «¿ENCAJA CON OTRO CLIENTE?» (app v785)  ·  node tests/dia-vacio.test.js
//
//  Asier, 23-dic-2026: «se puede cobrar menos cuando no hay trabajo para facturar algo… es mejor trabajar por 300 que no trabajar».
//  Los clientes y los precios de esta prueba son inventados.
// ─────────────────────────────────────────────────────────────────────────────
const fs = require('fs'), path = require('path'), vm = require('vm');
const HTML = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
let ok = 0, mal = 0;
function t(n, x, d) { if (x) { ok++; console.log('  OK  ' + n); } else { mal++; console.log('  ❌  ' + n + (d ? '\n      → ' + d : '')); } }
const i = HTML.indexOf("var _enc = { firma: ''"), j = HTML.indexOf('function mirarEncaje(aMano)', i);
const EL = {}, el = (id) => EL[id] || (EL[id] = { id, value: '', textContent: '', innerHTML: '', scrollIntoView() {} });
['encaje-caja', 'dto-medida', 'dto-medida-pct', 'dto-medida-msg'].forEach(el);
let pedidas = 0;
const ctx = { console, setTimeout: () => 0, document: { getElementById: id => EL[id] || null }, fetch: () => { pedidas++; return Promise.reject(new Error('no')); }, _encMapa: () => {} }; ctx.window = ctx;
vm.createContext(ctx); vm.runInContext(HTML.slice(i, j), ctx); ctx._encMapa = () => {};
const pinta = (d, abierto) => { ctx._enc.datos = d; ctx._enc.abierto = !!abierto; ctx._enc.cual = 0; ctx._encPintar(''); return EL['encaje-caja'].innerHTML; };
const texto = (x) => x.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, "'").replace(/\s+/g, ' ');
const FICHA = { ref: '9001', nombre: 'Cliente inventado', minutos: 240, horas_de: 'app', base: 1000 };
const VACIO = { dia: '2027-01-11', para: 'lunes 11 de enero', justo: false, baja: 17, base: 1000, oferta: 850, frase: 'El lunes 11 de enero tengo el equipo libre. Si lo hacemos ese día te lo dejo en 1.028,50 € con IVA, en vez de 1.210,00 €. ¿Te viene bien?' };
const PAREJA = { cabe: 'si', dia: '2027-01-12', dia_texto: 'martes 12 de enero', total: '7 h', km: 40, trabajos: 2, con_precio: true, precio: { baja: 10, base: 900, dia: 1200, minimo: 700 }, frase: 'frase de la pareja', avisos: [], tramos: [], otros: [{ nombre: 'Otro inventado', ref: '9002', abierto: false, base: 300, oferta: 300, minutos: 120, tel: '' }] };

console.log('\n══ A · EL DE DÍA ENTERO ══');
let x = pinta({ ok: true, grande: true, ficha: FICHA, encajes: [], motivo: 'Este es de día entero.', vacio: VACIO }), y = texto(x);
t('A1 · dice qué día está vacío y a cuánto se le puede dejar, con IVA', /El lunes 11 de enero lo tienes vacío\./.test(y) && /1\.028,50 €/.test(y) && /en vez de 1\.210,00 €/.test(y), y);
t('A2 · 🛑 primero, su precio', /Primero dale su precio/.test(y));
t('A3 · lleva la frase para el cliente y el botón con el porcentaje', y.includes('Si lo hacemos ese día te lo dejo en') && x.includes('onclick="encajePorcentaje(17)"') && /Preparar el 17 %/.test(y));

console.log('\n══ B · EL PEQUEÑO SIN PAREJA ══');
y = texto(pinta({ ok: true, ficha: FICHA, encajes: [], semana: [], espera: 'déjame mirar si lo junto', vacio: Object.assign({}, VACIO, { justo: true }) }));
t('B1 · si es el día que quiere, lo dice', /lo tienes vacío, y es el día que quiere/.test(y), y);
t('B2 · 🛑 no se contradice: ni «el precio se queda como está» ni la frase de esperar', !/se queda como está/.test(y) && !/déjame mirar/.test(y), y);
y = texto(x = pinta({ ok: true, ficha: FICHA, encajes: [], semana: [], espera: 'déjame mirar si lo junto', vacio: Object.assign({}, VACIO, { baja: 0, oferta: 1000 }) }));
t('B3 · si no se puede bajar, se ofrece el día al mismo precio y sin botón', /al precio que tiene/.test(y) && /se queda como está/.test(y) && !/encajePorcentaje/.test(x), y);
y = texto(pinta({ ok: true, ficha: FICHA, encajes: [], semana: [], espera: 'déjame mirar si lo junto', vacio: null }));
t('B4 · sin día vacío, todo como antes', /se queda como está/.test(y) && /déjame mirar si lo junto/.test(y) && !/vacío/.test(y), y);

console.log('\n══ C · CUANDO SÍ HAY PAREJA ══');
t('C1 · cerrada la caja, solo la pareja', !/vacío/.test(texto(pinta({ ok: true, ficha: FICHA, encajes: [PAREJA], semana: [], vacio: VACIO }))));
y = texto(pinta({ ok: true, ficha: FICHA, encajes: [PAREJA], semana: [], vacio: VACIO }, true));
t('C2 · abierta, el día vacío sale después, por si no se juntan', /Si no se juntan, el lunes 11 de enero lo tienes vacío/.test(y) && y.indexOf('Otro inventado') < y.indexOf('Si no se juntan'), y);

console.log('\n══ D · CON CUIDADO ══');
x = pinta({ ok: true, grande: true, ficha: FICHA, encajes: [], motivo: 'm', vacio: Object.assign({}, VACIO, { frase: '<img src=x onerror=1>', para: '<b>x</b>', baja: '17);alert(1' }) });
t('D1 · 🛑 nada de lo que llega se cuela como código', !/<img/.test(x) && !/<b>x<\/b>/.test(x) && !/alert\(1/.test(x));
ctx.encajePorcentaje(17);
t('D2 · 🛑 el botón solo rellena la casilla: ni aplica el descuento ni llama a nadie', EL['dto-medida-pct'].value === 17 && /Aplicar a todo/.test(EL['dto-medida-msg'].textContent) && pedidas === 0);
for (const m of ['cerrada', 'lejos']) t('D3 · ficha ' + m + ': no se habla de días vacíos', !/vacío/.test(texto(pinta({ ok: true, [m]: true, ficha: FICHA, encajes: [], motivo: 'm' }))));

console.log('\n' + ok + ' bien, ' + mal + ' mal'); process.exit(mal ? 1 : 0);
