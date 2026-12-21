'use strict';
// ══════════════════════════════════════════════════════════════════════════════════════
//  v770 · PERMISOS: «ACERA Y CIRCUTRANS · CONSULTA PREVIA» (Asier, 21-dic-2026)
//  «Pon un apartado también en Permisos de la app donde ponga circutrans y se pueda hacer también y probar y darle a
//  un botón y mandar en caso necesario.»
//  Se toma el código REAL del apartado y se le pone una pantalla y un servidor de mentira. Protege que preparar y probar
//  nunca manden al Ayuntamiento, que enviar pregunte antes y que la pantalla no decida a quién va.
// ══════════════════════════════════════════════════════════════════════════════════════
const fs = require('fs');
const path = require('path');
const h = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8').replace(/\r\n/g, '\n');
let bien = 0, mal = 0; const c = (n, x, d) => { if (x) { bien++; console.log('  ✅ ' + n); } else { mal++; console.log('  ❌ ' + n + (d ? '  →  ' + d : '')); } };

const i0 = h.indexOf('  // ── v770 · CONSULTA PREVIA'), i1 = h.indexOf('  window.permVistaPrevia = function(tipoDoc) {');
if (i0 < 0 || i1 < i0) { console.log('❌ no encuentro el código del apartado'); process.exit(1); }
const fuente = h.slice(i0, i1);
const k0 = h.indexOf("<div class='perm-card' id='cp-card'"), k1 = h.indexOf('<!-- RELLENAR DESDE PRESUPUESTO -->');
const tarjeta = h.slice(k0, k1);

console.log('\n══ A · LA TARJETA ══');
c('A1 · está en la pestaña Permisos, antes de «Rellenar desde presupuesto», y se llama Acera y Circutrans', k0 > 0 && k1 > k0 && /<h3>Acera y Circutrans · consulta previa<\/h3>/.test(tarjeta));
c('A2 · deja elegir Casco Viejo, carga y descarga, parada de autobús y parada de taxis', ['casco_viejo', 'carga_descarga', 'parada_bus', 'parada_taxi', 'acera', 'peatonal'].every(z => tarjeta.includes("value='" + z + "'")));
c('A3 · tiene los tres pasos: preparar, mandarme una prueba y enviar al Ayuntamiento', /onclick='cpPreparar\(false\)'/.test(tarjeta) && /onclick='cpEnviar\(true\)'>🧪 Mandarme una prueba/.test(tarjeta) && /onclick='cpEnviar\(false\)'>📧 Enviar al Ayuntamiento/.test(tarjeta));
c('A4 · dice que la prueba no va al Ayuntamiento', /Al Ayuntamiento no va\./.test(tarjeta));
c('A5 · deja colocar el vehículo y añadir papeles desde el móvil', /onclick='cpColocar\(\)'/.test(tarjeta) && /id='cp_files' multiple/.test(tarjeta));

c('A6 · 🛑 arriba del todo de Permisos hay un botón que lleva al apartado (v771: «¿pero dónde está? no lo veo»)', (() => { const b = h.indexOf("onclick='cpIr()'"), f = h.indexOf("id='perm-form-card'"); return b > 0 && b < f && /Acera y Circutrans · consulta previa ⬇/.test(h.slice(b, b + 120)) && /window\.cpIr = function/.test(fuente) && /scrollIntoView/.test(fuente); })());

// la pantalla de mentira
function pantalla() {
  const els = {};
  const el = (id) => els[id] || (els[id] = { id, value: '', textContent: '', innerHTML: '', disabled: false, style: {}, files: [] });
  const w = { pedidos: [], confirmes: [], alertas: [], registros: [], abiertas: [], diSi: true };
  const RESP = { ok: true, a_quien: 'Área de Movilidad (circutrans)', para: 'circutrans@bilbao.eus', telefono: '94 420 59 76', asunto: 'CONSULTA PREVIA (PLAZA NUEVA 4)', texto: 'Buenos días:\n\nTexto.', adjuntar: ['El BOCETO', 'La solicitud'], despues: ['Contestan'],
    aviso_plazo: '', responder_a: 'admin@azkarmudanzas.com', boceto: { fotos: [{ nombre: 'Plano desde arriba', url: 'https://x/plano' }, { nombre: 'A pie de calle', url: 'https://x/calle' }], enlace: 'https://x/editor', con_calle: true } };
  const fetchF = (url, o) => {
    const cuerpo = JSON.parse(o.body); w.pedidos.push({ url, cuerpo, llave: o.headers['x-api-key'] });
    const j = w.falla ? { ok: false, error: 'No se ha enviado: fallo de mentira' } : /preparar/.test(url) ? RESP : { ok: true, prueba: !!cuerpo.prueba, destinatarios: [cuerpo.prueba ? 'info@azkarmudanzas.com' : 'circutrans@bilbao.eus'], adjuntos: ['a', 'b'], enviados: 'Enviados', emailId: 'e1', aviso: '' };
    return Promise.resolve({ status: 200, json: () => Promise.resolve(j) });
  };
  const win = { open: (u) => w.abiertas.push(u) };
  const fn = new Function('document', 'window', 'fetch', 'confirm', 'alert', 'PERM_RAILWAY', 'PERM_GET_KEY', 'enviosRegistrar', 'datoDeLaFicha', 'FileReader', fuente + '\nreturn window;');
  fn({ getElementById: el }, win, fetchF, (m) => { w.confirmes.push(m); return w.diSi; }, (m) => w.alertas.push(m), 'https://srv', () => 'LLAVE', function () { w.registros.push([].slice.call(arguments)); },
    (k) => ({ rec: 'Ibaigane 17, Getxo', ent: 'Plaza Nueva 4, Bilbao', fserv: '2027-02-10' })[k] || '', function () { });
  w.win = win; w.el = el;
  w.rellena = () => { el('cp_direccion').value = 'Plaza Nueva 4'; el('cp_muni').value = 'Bilbao'; el('cp_zona').value = 'casco_viejo'; el('cp_veh').value = 'furgoneta'; el('cp_fecha').value = '2027-02-10'; el('cp_motivo').value = 'Bajar un piano por la fachada'; };
  return w;
}
const espera = () => new Promise(r => setTimeout(r, 20));

(async () => {
  console.log('\n══ B · PREPARAR ══');
  let w = pantalla();
  w.win.cpPreparar(false); await espera();
  c('B1 · sin dirección no pide nada al servidor y dice qué falta', w.pedidos.length === 0 && /dirección exacta/.test(w.el('cp-estado').textContent));
  w.rellena(); w.el('cp_motivo').value = '';
  w.win.cpPreparar(false); await espera();
  c('B2 · sin el «para qué es», tampoco', w.pedidos.length === 0 && /para qué es/.test(w.el('cp-estado').textContent));
  w.rellena(); w.win.cpPreparar(false); await espera();
  const p = w.pedidos[0] || {};
  c('B3 · 🛑 preparar llama a su puerta, con la llave, y sin «prueba» ni «confirmado»', w.pedidos.length === 1 && p.url === 'https://srv/api/permisos/consulta-previa/preparar' && p.llave === 'LLAVE' && p.cuerpo.zona === 'casco_viejo' && p.cuerpo.prueba === undefined && p.cuerpo.confirmado === undefined, JSON.stringify(p));
  c('B4 · enseña a quién va, el asunto, el texto y el boceto', /circutrans@bilbao\.eus/.test(w.el('cp-destino').innerHTML) && w.el('cp_asunto').value === 'CONSULTA PREVIA (PLAZA NUEVA 4)' && /Texto\./.test(w.el('cp_texto').value) && (w.el('cp-boceto').innerHTML.match(/<img /g) || []).length === 2 && w.el('cp-res').style.display === 'block');
  c('B5 · y avisa de que no se ha enviado nada', /No se ha enviado nada/.test(w.el('cp-estado').textContent) && w.el('cp-estado2').textContent === w.el('cp-estado').textContent);
  w.el('cp_texto').value = 'Texto retocado por Asier';
  w.win.cpPreparar(true); await espera();
  c('B6 · «ya lo he colocado: actualizar» rehace el boceto sin pisar el vehículo ni el texto retocado', w.pedidos[1].cuerpo.conservar_boceto === true && w.el('cp_texto').value === 'Texto retocado por Asier');
  w.win.cpColocar();
  c('B7 · «colocar el vehículo» abre la página de colocarlo', w.abiertas.length === 1 && w.abiertas[0] === 'https://x/editor');

  console.log('\n══ C · LA PRUEBA ══');
  w = pantalla(); w.rellena();
  w.win.cpEnviar(true); await espera();
  c('C1 · sin preparar antes, no manda nada', w.pedidos.length === 0 && /Primero prepara/.test(w.el('cp-estado').textContent));
  w.win.cpPreparar(false); await espera();
  w.win.cpEnviar(true); await espera();
  const pr = w.pedidos[1] || {};
  c('C2 · 🛑 la prueba sale con prueba=true y SIN «confirmado»: no puede ir al Ayuntamiento', pr.url === 'https://srv/api/permisos/consulta-previa/enviar' && pr.cuerpo.prueba === true && pr.cuerpo.confirmado === undefined, JSON.stringify(pr.cuerpo).slice(0, 200));
  c('C3 · no pregunta nada ni lo apunta como enviado', w.confirmes.length === 0 && w.registros.length === 0);
  c('C4 · y dice que al Ayuntamiento no ha ido nada', /Prueba enviada a info@azkarmudanzas\.com/.test(w.el('cp-estado2').textContent) && /Al Ayuntamiento NO ha ido nada/.test(w.el('cp-estado2').textContent));

  console.log('\n══ D · ENVIAR AL AYUNTAMIENTO ══');
  w = pantalla(); w.rellena(); w.win.cpPreparar(false); await espera();
  w.diSi = false;
  w.win.cpEnviar(false); await espera();
  c('D1 · 🛑 pregunta antes, diciendo a quién va; si dices que no, no sale nada', w.confirmes.length === 1 && /AL AYUNTAMIENTO/.test(w.confirmes[0]) && /circutrans@bilbao\.eus/.test(w.confirmes[0]) && w.pedidos.length === 1);
  w.diSi = true; w.el('cp_asunto').value = 'ASUNTO RETOCADO';
  w.win.cpEnviar(false); await espera();
  const en = w.pedidos[1] || {};
  c('D2 · 🛑 con el sí, sale con confirmado=true y sin «prueba»', en.cuerpo && en.cuerpo.confirmado === true && en.cuerpo.prueba === undefined && en.cuerpo.asunto === 'ASUNTO RETOCADO');
  c('D3 · 🛑 la pantalla no manda a quién va: eso lo pone el servidor', en.cuerpo && en.cuerpo.para === undefined && en.cuerpo.destinatarios === undefined);
  c('D4 · queda en el registro de envíos y lo dice', w.registros.length === 1 && w.registros[0][0] === 'consulta-previa' && w.registros[0][4] === 'OK' && /Enviado a circutrans@bilbao\.eus/.test(w.el('cp-estado2').textContent));
  w = pantalla(); w.rellena(); w.win.cpPreparar(false); await espera();
  w.falla = true;
  w.win.cpEnviar(false); await espera();
  c('D5 · 🛑 si el servidor dice que no se ha enviado, la pantalla lo dice y lo apunta como ERROR', /No se ha enviado/.test(w.el('cp-estado2').textContent) && w.registros.length === 1 && w.registros[0][4] === 'ERROR' && w.alertas.length === 0);

  console.log('\n══ E · DESDE EL PRESUPUESTO ══');
  w = pantalla();
  w.win.cpDesdePresupuesto('recogida');
  c('E1 · copia la dirección de recogida, su pueblo y el día', w.el('cp_direccion').value === 'IBAIGANE 17, GETXO' && w.el('cp_muni').value === 'Getxo' && w.el('cp_fecha').value === '2027-02-10');
  w.win.cpDesdePresupuesto('entrega');
  c('E2 · y la de entrega', w.el('cp_direccion').value === 'PLAZA NUEVA 4, BILBAO' && w.el('cp_muni').value === 'Bilbao');

  console.log('\n══ F · LA VERSIÓN ══');
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8'), vj = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'version.json'), 'utf8'));
  const v = (/var APP_VERSION = '(v\d+)';/.exec(h) || [])[1];
  c('F1 · la app, el service worker y version.json dicen la misma versión (v770 o posterior)', !!v && Number(v.slice(1)) >= 770 && sw.includes("'azkar-pwa-" + v + "'") && vj.version === v, v);

  console.log('\n──────────────────────────────────────────────\n  ' + bien + ' bien · ' + mal + ' mal\n──────────────────────────────────────────────');
  process.exit(mal ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
