// Navegação: abertura → corpo → modal do órgão → tela 3D do órgão → viagens.
import * as THREE from 'three';
import { SISTEMAS, ORGAOS, VIAGENS, CREDITOS } from './dados/orgaos.js';
import { iniciarCena, voar, distancia, desl, tela, selecionar, controles, tamanho, camera, recuar, mapaVisivel, medidor, qualidade, aliviar, aCadaQuadro, calmo } from './cena.js';
import { carregar, posicionarExtras, estado, mostrarCorpo, mostrarSo, mostrarConexao, mostrarViagem, esconderTudo, realcar, separar, cortar, deslocamento, caixaSeparada, trocarCamada, partes, porOrgao, caixas, sistemaDe, permitido, detalheDe, manifesto, chao } from './corpo.js';
import { prepararViagens, ROTEIRO, ligarFluxos, fluxosAtivos } from './viagens.js';
import { rotular, marcar, contar } from './rotulos.js';
import { vida, ligarSom, mudo, rpm } from './som.js';

const $ = s => document.getElementById(s), el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
const CAMADAS = [['pele', 'Pele'], ['musculos', 'Músculos'], ['esqueleto', 'Esqueleto'], ['orgaos', 'Órgãos']];
const LIGA = [['circ', 'circulatorio', 'Circulatório'], ['resp', 'respiratorio', 'Respiratório'], ['excr', 'excretor', 'Excretor']];
const VISTA = { encefalo: [1.05, .14], medula: [2.5, .05], olhos: [.62, .12], diafragma: [.35, .22], lingua: [.7, .3], laringe: [.5, .1], traqueia: [.45, .05], musculos: [.45, .03], coracao: [.08, .05], prostata: [.6, .1], testiculos: [.4, .1], uretra: [.95, .05], bexiga: [.4, .15], rins: [.12, .05], pancreas: [0, .1], hipofise: [.7, .1], suprarrenais: [0, .08], baco: [.9, .1], utero: [.2, .08], vesicula: [-.3, 0], 'intestino-grosso': [.1, .06] };
const CORTE = new Set(['coracao', 'rins', 'encefalo', 'pulmoes', 'olhos']);
export const nav = { tela: 'abertura', org: null, aba: 'partes', parte: null, viagem: null, passo: 0 };
const ordem = () => Object.values(SISTEMAS).flatMap(s => s.orgaos).filter(permitido);
const corDe = o => SISTEMAS[sistemaDe[o]].cor;
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function ir(t, o = {}) {
  Object.assign(nav, { tela: t }, o); document.body.dataset.tela = t; realcar(null); $('dica').textContent = ''; $('dica').classList.remove('on');
  document.body.style.setProperty('--c', t === 'viagem' ? VIAGENS[nav.viagem].cor : nav.org && t !== 'corpo' ? corDe(nav.org) : '#9fe8dc');
  if (t !== 'viagem') ligarFluxos([], null); if (t !== 'tela' && t !== 'viagem') rotular([]);
  chao().visible = t === 'corpo' || t === 'abertura'; controles.autoRotate = false;
  const { W, H } = tamanho(); desl.ax = t === 'modal' ? Math.min(W * .4, 760) / 2 : t === 'tela' ? Math.min(W * .34, 640) / 2 : 0; desl.ay = t === 'viagem' ? H * .12 : t === 'corpo' ? H * .025 : 0;
  ({ abertura: telaAbertura, corpo: telaCorpo, modal: telaModal, tela: telaOrgao, viagem: telaViagem })[t](); som(); desenharBase();
}
function som() { const s = nav.org ? sistemaDe[nav.org] : null; vida.ouvir = nav.tela === 'viagem' ? VIAGENS[nav.viagem].som : (nav.tela === 'modal' || nav.tela === 'tela') ? (nav.aba === 'circ' && nav.tela === 'tela' ? 'coracao' : nav.aba === 'resp' && nav.tela === 'tela' ? 'pulmao' : s === 'circulatorio' ? 'coracao' : s === 'respiratorio' ? 'pulmao' : null) : nav.tela === 'corpo' ? (estado.sistema === 'circulatorio' ? 'coracao' : estado.sistema === 'respiratorio' ? 'pulmao' : null) : null; }

/* ---------- abertura ---------- */
let relogio = null;
function telaAbertura() { clearInterval(relogio); desl.ax = -tamanho().W * .17; estado.camada = 'orgaos'; mostrarCorpo(); voar({ alvo: [0, -.1, 0], dist: 37, az: .35, el: .03, dur: .01 }); controles.autoRotate = !calmo; controles.autoRotateSpeed = 1.1; let k = 3; if (!calmo) relogio = setInterval(() => { if (nav.tela === 'abertura' && !document.hidden) trocarCamada(CAMADAS[k = (k + 1) % 4][0], 3); }, 5200); }

/* ---------- corpo ---------- */
function telaCorpo(voa = true) {
  clearInterval(relogio); nav.org = null; nav.aba = 'partes'; mostrarCorpo(); $('titulo').textContent = 'Corpo Humano'; desenharSistemas();
  if (!voa) return; const s = estado.sistema && estado.camada === 'orgaos' && estado.sistema !== 'estrutura' ? uniao(SISTEMAS[estado.sistema].orgaos.filter(o => porOrgao[o]?.some(m => m.userData.alfaA > 0))) : null;
  if (s && !s.isEmpty() && estado.sistema !== 'circulatorio') voar({ alvo: s.getCenter(new THREE.Vector3()).toArray(), dist: Math.max(8, distancia(s, 1.7)), az: .15, el: .05 }); else voar({ alvo: [0, -.15, 0], dist: distancia(new THREE.Box3(new THREE.Vector3(-3.3, -8.8, -1), new THREE.Vector3(3.3, 8.5, 1)), 1.13), az: .12, el: .03 });
}
const uniao = l => l.reduce((b, o) => caixas[o] ? b.union(caixas[o]) : b, new THREE.Box3());
function desenharSistemas() {
  $('sistemas').replaceChildren(...Object.entries(SISTEMAS).filter(([k]) => k !== 'estrutura' && !(k === 'reprodutor' && estado.semReprodutor)).map(([k, s]) => {
    const b = el(`<button class="sis" style="--c:${s.cor}" aria-pressed="${estado.sistema === k}"><i></i>${s.nome}</button>`); b.onclick = () => escolherSistema(estado.sistema === k ? null : k); return b;
  }));
  if (estado.sistema === 'reprodutor' && !estado.semReprodutor) { const g = el('<div class="segmento mini" role="group" aria-label="Corpo"></div>'); for (const [v, n] of [['m', 'Masculino'], ['f', 'Feminino']]) { const b = el(`<button aria-pressed="${estado.genero === v}">${n}</button>`); b.onclick = () => { estado.genero = v; telaCorpo(); }; g.append(b); } $('sistemas').append(g); }
}
function escolherSistema(s) { if (estado.camada !== 'orgaos') trocarCamada('orgaos', 1.4); estado.sistema = s; telaCorpo(); som(); desenharBase(); }

/* ---------- modal ---------- */
function telaModal() {
  clearInterval(relogio); const id = nav.org, o = ORGAOS[id], s = SISTEMAS[sistemaDe[id]], cam = ['pele', 'musculos', 'esqueleto'].includes(id) ? id : 'orgaos';
  if (['utero', 'ovarios'].includes(id)) estado.genero = 'f'; if (['testiculos', 'prostata'].includes(id)) estado.genero = 'm';
  if (cam !== estado.camada) trocarCamada(cam, 1.4); estado.sistema = null; mostrarCorpo(id);
  const b = caixas[id], g = b.getSize(new THREE.Vector3()).length() > 9, [az, el_] = VISTA[id] ?? [0, .06];
  voar({ alvo: g ? [0, -.1, 0] : b.getCenter(new THREE.Vector3()).toArray(), dist: g ? distancia(b, 1.12) : Math.max(8.5, distancia(b, 2.5)), az: Math.abs(az) > 1.2 ? az : az * .8, el: el_ });
  $('titulo').textContent = o.nome;
  $('painel').innerHTML = `<div class="ficha" role="dialog" aria-label="${o.nome}"><button class="fechar" aria-label="Fechar ficha">✕</button>
    <span class="chip">${s.nome}</span><h2>${o.nome}</h2><p class="resumo">${esc(o.resumo)}</p><p class="faz">${esc(o.faz)}</p>
    <dl class="fatos">${o.fatos.map(([n, t]) => `<div><dt>${esc(n)}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl>
    <div class="nota sabia"><h3>Você sabia?</h3><p>${esc(o.sabia)}</p></div><div class="nota"><h3>Como cuidar</h3><p>${esc(o.cuidar)}</p></div>
    <div class="acoes"><button class="bt ant" aria-label="Órgão anterior">←</button><button class="primario explorar">Explorar em 3D</button><button class="bt prox" aria-label="Próximo órgão">→</button></div></div>`;
  const p = $('painel'); p.scrollTop = 0; p.querySelector('.fechar').onclick = () => ir('corpo'); p.querySelector('.explorar').onclick = () => ir('tela', { aba: 'partes', parte: null }); p.querySelector('.ant').onclick = () => vizinho(-1); p.querySelector('.prox').onclick = () => vizinho(1);
}
function vizinho(d) { const l = ordem(), i = l.indexOf(nav.org), n = l[(i + d + l.length) % l.length]; ir(nav.tela === 'tela' ? 'tela' : 'modal', { org: n, parte: null, aba: nav.tela === 'tela' ? nav.aba : 'partes' }); }

/* ---------- tela do órgão ---------- */
const ferr = { sep: 0, corte: 0 };
function telaOrgao() {
  clearInterval(relogio); const id = nav.org, o = ORGAOS[id], det = detalheDe(id); $('titulo').textContent = o.nome; ferr.sep = 0; ferr.corte = nav.aba === 'partes' && id === 'rins' ? .5 : 0;
  if (['utero', 'ovarios'].includes(id)) estado.genero = 'f'; if (['testiculos', 'prostata'].includes(id)) estado.genero = 'm';
  const abas = [['partes', 'Partes'], ...LIGA.map(([k, , n]) => [k, n])];
  $('painel').innerHTML = `<div class="ficha"><h2>${o.nome}</h2><div class="abas" role="tablist">${abas.map(([k, n]) => `<button role="tab" data-a="${k}" aria-selected="${nav.aba === k}">${n}</button>`).join('')}</div><div id="conteudo" role="tabpanel"></div>
    <div class="acoes"><button class="bt ant" aria-label="Órgão anterior">←</button><button class="bt largo ficha-bt">Ver ficha</button><button class="bt prox" aria-label="Próximo órgão">→</button></div></div>`;
  const p = $('painel'); p.querySelectorAll('[data-a]').forEach(b => b.onclick = () => ir('tela', { aba: b.dataset.a, parte: null })); p.querySelector('.ant').onclick = () => vizinho(-1); p.querySelector('.prox').onclick = () => vizinho(1); p.querySelector('.ficha-bt').onclick = () => ir('modal', { aba: 'partes' });
  if (nav.aba === 'partes') {
    mostrarSo(det); separar(det, 0); cortar(det, ferr.corte); const b = caixas[det], [az, e] = VISTA[id] ?? [0, .06], c = b.getCenter(new THREE.Vector3());
    voar({ alvo: c.toArray(), dist: Math.max(.5, distancia(b, 1.32)), az, el: e });
    mapa = mapaVisivel(m => m.userData.org === det && !['humor-vitreo', 'cornea', 'capsula'].includes(m.userData.parte)); rotular(o.partes.map((x, k) => ({ nome: x.nome, ...ancora(det, x), clique: () => escolherParte(nav.parte === k ? null : k) })), 1, c); conteudoPartes(); marcar(nav.parte);
  } else {
    const [k, sis, n] = LIGA.find(l => l[0] === nav.aba); mostrarConexao(id, sis); rotular([]); const grande = sis === 'circulatorio' || ['pele', 'musculos', 'esqueleto', 'vasos'].includes(id);
    const b = uniao(SISTEMAS[sis].orgaos).union(caixas[id]); if (sis === 'circulatorio' && !['pele', 'musculos', 'esqueleto', 'vasos', 'coracao'].includes(id)) { b.copy(caixas[id]).union(caixas.coracao); const t = b.getSize(new THREE.Vector3()).y; b.expandByScalar(Math.max(.8, 1.9 - t * .3)); }
    voar({ alvo: b.getCenter(new THREE.Vector3()).toArray(), dist: distancia(b, grande && b.getSize(new THREE.Vector3()).y > 12 ? 1.1 : 1.3), az: id === 'medula' ? 2.7 : .25, el: .06 });
    $('conteudo').innerHTML = `<div class="ligacao" style="--c:${SISTEMAS[sis].cor}"><h3>${sistemaDe[id] === sis ? 'O papel dele no sistema' : 'Como se conecta ao sistema'} ${n.toLowerCase()}</h3><p>${esc(o[k])}</p></div><p class="legenda"><i style="background:${corDe(id)}"></i>${o.nome} em destaque <i style="background:${SISTEMAS[sis].cor}"></i>Sistema ${n.toLowerCase()}</p>${sis === 'circulatorio' ? '<p class="legenda">Azul: sangue pobre em oxigênio. Vermelho: rico em oxigênio. É só um código de cores.</p>' : ''}<button class="bt largo viagem">Fazer a viagem ${sis === 'circulatorio' ? 'do sangue' : sis === 'respiratorio' ? 'do ar' : 'da urina'}</button>`;
    $('conteudo').querySelector('.viagem').onclick = () => ir('viagem', { viagem: sis === 'circulatorio' ? 'sangue' : sis === 'respiratorio' ? 'ar' : 'urina', passo: 0 });
  }
}
function conteudoPartes() {
  const o = ORGAOS[nav.org], x = nav.parte === null ? null : o.partes[nav.parte];
  $('conteudo').innerHTML = `<div class="parte-foco">${x ? `<h3>${x.nome}</h3><p>${esc(x.texto)}</p>` : `<p>Clique em uma etiqueta ou em um nome abaixo.</p>${o.partes.some(p => ancora(detalheDe(nav.org), p).dentro) ? '<p class="legenda">Linha tracejada: fica por dentro. Separe ou corte para ver.</p>' : ''}`}</div><ul class="partes">${o.partes.map((p, k) => `<li><button data-k="${k}" aria-pressed="${nav.parte === k}">${p.nome}</button></li>`).join('')}</ul>`;
  $('conteudo').querySelectorAll('[data-k]').forEach(b => b.onclick = () => escolherParte(nav.parte === +b.dataset.k ? null : +b.dataset.k));
}
function escolherParte(k) { nav.parte = k; if (k !== null) { const a = ancora(detalheDe(nav.org), ORGAOS[nav.org].partes[k]); if (a.nrm) { const p = a.pos(new THREE.Vector3()), v = camera.position.clone().sub(p).normalize(); if (a.nrm.dot(v) < 0 && Math.hypot(a.nrm.x, a.nrm.z) > .3) voar({ alvo: controles.target.toArray(), dist: camera.position.distanceTo(controles.target), az: Math.atan2(a.nrm.x, a.nrm.z), el: .08 }); } } const det = detalheDe(nav.org), x = k === null ? null : ORGAOS[nav.org].partes[k], n = new Set(ORGAOS[nav.org].partes.map(p => p.malha).filter(Boolean)); mostrarSo(det, x?.malha && n.size > 1 ? x.malha : null); conteudoPartes(); marcar(k); }
/* ponto 3D de cada etiqueta, preso à superfície da malha */
const cacheA = new Map(); let mapa = null;
function ancora(org, x) {
  const ch = org + x.nome; if (!cacheA.has(ch)) cacheA.set(ch, acharAncora(org, x)); const { m, p, n, dentro } = cacheA.get(ch), d = new THREE.Vector3();
  void d; return { pos: v => v.copy(p).multiply(m.scale).add(m.position), nrm: x.atras ? n : null, dentro };
}
const ATRAS = new THREE.Vector3(0, 0, -1);
function acharAncora(org, x) {
  const ms = porOrgao[org]; if (x.ancora) return { m: ms[0], p: new THREE.Vector3(...manifesto.ancoras[org][x.ancora]), n: ATRAS };
  const m = x.malha ? ms.find(k => k.userData.parte === x.malha) : ms[0], a = m.geometry.attributes.position, b = m.geometry.boundingBox, q = new THREE.Vector3(), melhor = new THREE.Vector3(); let nota = 1e9;
  if (x.pos) { const alvo = new THREE.Vector3(...['x', 'y', 'z'].map((e, i) => b.min[e] + (b.max[e] - b.min[e]) * x.pos[i])); for (let i = 0; i < a.count; i++) { const d = q.fromBufferAttribute(a, i).distanceToSquared(alvo); if (d < nota) { nota = d; melhor.copy(q); } } return { m, p: melhor, n: ATRAS }; }
  {
    // prefere um ponto realmente visível, perto do miolo da área visível
    if (mapa) { const { w, h, c, em } = mapa; let sx = 0, sy = 0, n = 0; for (let y = 0; y < h; y += 2) for (let X = 0; X < w; X += 2) if (em(m, X, y)) { sx += X; sy += y; n++; }
      if (n > 14) { sx /= n; sy /= n; for (let i = 0; i < a.count; i++) { q.fromBufferAttribute(a, i).add(m.userData.base); const d = q.distanceTo(c.position); q.project(c); const X = Math.round((q.x + 1) / 2 * w), Y = Math.round((q.y + 1) / 2 * h); if (!em(m, X, Y) || !em(m, X + 1, Y) || !em(m, X - 1, Y)) continue; const s = Math.hypot(X - sx, Y - sy) + d * 12; if (s < nota) { nota = s; melhor.fromBufferAttribute(a, i); } } if (nota < 1e9) return { m, p: melhor }; } }
    const [az, e] = VISTA[org === 'rim' ? 'rins' : org === 'olho' ? 'olhos' : org] ?? [0, .06], dir = new THREE.Vector3(Math.sin(az) * Math.cos(e), Math.sin(e), Math.cos(az) * Math.cos(e)), n = m.geometry.attributes.normal, c = new THREE.Vector3(); for (let i = 0; i < a.count; i++) c.add(q.fromBufferAttribute(a, i)); c.divideScalar(a.count);
    const T = b.getSize(new THREE.Vector3()).length(); for (let i = 0; i < a.count; i++) { q.fromBufferAttribute(a, i); const f = n.getX(i) * dir.x + n.getY(i) * dir.y + n.getZ(i) * dir.z, d = q.clone().sub(c), pr = d.dot(dir), lat = Math.sqrt(Math.max(0, d.lengthSq() - pr * pr)); const s = lat / T - pr / T * .8 - f * .06; if (s < nota) { nota = s; melhor.copy(q); } } }
  return { m, p: melhor, dentro: true };
}

/* ---------- viagens ---------- */
function telaViagem() {
  clearInterval(relogio); prepararViagens(); const vg = VIAGENS[nav.viagem], ps = vg.passos[nav.passo], r = ROTEIRO[nav.viagem][nav.passo], { H } = tamanho(); $('titulo').textContent = vg.nome;
  if (r.cena) esconderTudo(); else mostrarViagem(r.orgs, r.sol); ligarFluxos(r.fl, r.cena, r.alt); void H;
  const bx = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...r.alvo), new THREE.Vector3(r.alt * .75, r.alt, .1)); voar({ alvo: r.alvo, dist: distancia(bx, 1.08), az: r.az, el: .05, dur: 1.8 });
  rotular((r.rot ?? []).map(([nome, p]) => ({ nome, pos: v => v.set(...p) })), 1, new THREE.Vector3(...r.alvo));
  const n = vg.passos.length; $('passo').innerHTML = `<button class="bt ant" aria-label="Passo anterior" ${nav.passo ? '' : 'disabled'}>←</button><div class="txt"><span class="conta">Passo ${nav.passo + 1} de ${n}</span><h2>${ps.titulo}</h2><p>${esc(ps.texto)}</p>${vg.aviso && nav.passo === 0 ? `<p class="aviso">${esc(vg.aviso)}</p>` : ''}<div class="barra" aria-hidden="true">${vg.passos.map((_, k) => `<i class="${k <= nav.passo ? 'on' : ''}"></i>`).join('')}</div></div><button class="primario prox">${nav.passo < n - 1 ? 'Próximo →' : 'Terminar'}</button>`;
  $('passo').querySelector('.ant').onclick = () => andar(-1); $('passo').querySelector('.prox').onclick = () => andar(1);
}
function andar(d) { const n = VIAGENS[nav.viagem].passos.length, k = nav.passo + d; if (k < 0) return; if (k >= n) return ir('corpo'); ir('viagem', { passo: k }); }

/* ---------- barra de baixo ---------- */
function desenharBase() {
  $('camadas').replaceChildren(...CAMADAS.map(([k, n]) => { const b = el(`<button aria-pressed="${estado.camada === k}">${n}</button>`); b.onclick = () => camada(k); return b; }));
  const f = $('ferramentas'); f.replaceChildren(); if (nav.tela === 'tela' && nav.aba === 'partes') {
    const det = detalheDe(nav.org), corr = (n, k, fn) => { const l = el(`<label class="desliza"><span>${n}</span><input type="range" min="0" max="1" step=".01" value="${ferr[k]}"></label>`); l.lastChild.oninput = e => { ferr[k] = +e.target.value; fn(det, ferr[k]); }; f.append(l); };
    if (new Set(porOrgao[det].map(m => m.userData.parte)).size > 1 && !['musculos', 'esqueleto', 'pele', 'vasos'].includes(nav.org)) corr('Separar partes', 'sep', (o, k) => { separar(o, k); const c = caixaSeparada(o, k), m = caixas[o].getCenter(new THREE.Vector3()), t = c.getSize(new THREE.Vector3()), f = c.getCenter(new THREE.Vector3()).sub(m); recuar(distancia(new THREE.Box3().setFromCenterAndSize(m, new THREE.Vector3(t.x + 2 * Math.abs(f.x), t.y + 2 * Math.abs(f.y), t.z * 1.4)), 1.3)); }); if (CORTE.has(nav.org)) corr('Cortar ao meio', 'corte', (o, k) => cortar(o, k * .95));
  }
  textoVital();
}
function camada(k) { const perto = !!estado.sistema; trocarCamada(k); telaCorpoLeve(perto); som(); desenharBase(); }
function telaCorpoLeve(voa) { desenharSistemas(); if (voa) voar({ alvo: [0, -.15, 0], dist: distancia(new THREE.Box3(new THREE.Vector3(-3.3, -8.8, -1), new THREE.Vector3(3.3, 8.5, 1)), 1.13), az: .12, el: .03 }); }
function textoVital() { const e = vida.bpm < 85 ? 'repouso' : vida.bpm < 120 ? 'caminhando' : 'correndo'; $('bpm-txt').innerHTML = `<b>${vida.bpm}</b> bpm · ${e}`; $('bpm').value = vida.bpm; $('bpm').title = `Cerca de ${Math.round(rpm())} respirações por minuto`; $('bt-som').textContent = vida.mudo ? 'Som desligado' : 'Som ligado'; $('bt-som').setAttribute('aria-pressed', !vida.mudo); }

/* ---------- lista e ajustes ---------- */
function abrirLista() {
  const d = $('lista'); d.innerHTML = `<form method="dialog"><h2>Escolha um órgão</h2><button class="fechar" aria-label="Fechar lista">✕</button></form><input id="busca" type="search" placeholder="Buscar órgão" aria-label="Buscar órgão"><div class="colunas">${Object.entries(SISTEMAS).map(([k, s]) => { const l = s.orgaos.filter(permitido); return l.length ? `<section style="--c:${s.cor}"><h3>${s.nome}</h3>${l.map(o => `<button data-o="${o}">${ORGAOS[o].nome}</button>`).join('')}</section>` : ''; }).join('')}</div>`;
  const lim = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); d.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { d.close(); ir('modal', { org: b.dataset.o }); });
  d.querySelector('#busca').oninput = e => { const q = lim(e.target.value); d.querySelectorAll('[data-o]').forEach(b => b.hidden = !lim(b.textContent).includes(q)); d.querySelectorAll('section').forEach(s => s.hidden = ![...s.querySelectorAll('[data-o]')].some(b => !b.hidden)); };
  d.querySelector('#busca').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); const q = lim(e.target.value), l = [...d.querySelectorAll('[data-o]:not([hidden])')]; (l.find(b => lim(b.textContent).startsWith(q)) ?? l[0])?.click(); } }; d.showModal(); d.querySelector('#busca').focus();
}
function abrirAjustes() {
  const d = $('ajustes'); d.innerHTML = `<form method="dialog"><h2>Ajustes</h2><button class="fechar" aria-label="Fechar ajustes">✕</button></form>
   <label class="chave"><input type="checkbox" id="aj-rep" ${estado.semReprodutor ? '' : 'checked'}><span>Mostrar o sistema reprodutor<small>A escolha fica guardada neste navegador.</small></span></label>
   <label class="chave"><input type="checkbox" id="aj-som" ${vida.mudo ? '' : 'checked'}><span>Som do coração e da respiração<small>Toca só nas telas desses sistemas.</small></span></label>
   <button class="bt" id="aj-cheia">Tela cheia</button> <button class="bt" id="aj-leve">Modo leve, para computador lento</button>
   <h3>Atalhos</h3><dl class="atalhos"><div><dt>← →</dt><dd>órgão ou passo anterior e próximo (funciona com passador de slides)</dd></div><div><dt>Esc</dt><dd>voltar</dd></div><div><dt>1 a 4</dt><dd>pele, músculos, esqueleto, órgãos</dd></div><div><dt>O</dt><dd>lista de órgãos</dd></div><div><dt>F</dt><dd>tela cheia</dd></div><div><dt>M</dt><dd>som</dd></div><div><dt>R</dt><dd>mostrar ou ocultar o reprodutor</dd></div></dl>
   <h3>Créditos</h3>${CREDITOS.map(([n, t, u]) => `<p class="credito"><b>${n}.</b> ${t}${u ? ` <span class="url">${u}</span>` : ''}</p>`).join('')}`;
  d.querySelector('#aj-rep').onchange = e => ocultarRep(!e.target.checked); d.querySelector('#aj-som').onchange = e => { mudo(!e.target.checked); textoVital(); }; d.querySelector('#aj-cheia').onclick = cheia; d.querySelector('#aj-leve').onclick = e => { aliviar(); e.target.textContent = 'Modo leve ligado'; }; d.showModal();
}
function ocultarRep(v) {
  estado.semReprodutor = v; localStorage.setItem('ocultarReprodutor', v ? '1' : '0'); if (v && estado.sistema === 'reprodutor') estado.sistema = null;
  if (v && nav.org && sistemaDe[nav.org] === 'reprodutor') ir('corpo'); else if (nav.tela === 'corpo') telaCorpo(false); else if (nav.tela === 'modal') mostrarCorpo(nav.org); else if (nav.tela === 'abertura') mostrarCorpo();
  avisar(v ? 'Sistema reprodutor oculto' : 'Sistema reprodutor visível');
}
function cheia() { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => avisar('Este navegador não permitiu a tela cheia. Tente F11.')); }
let tAviso; function avisar(t) { const d = $('dica'); d.textContent = t; d.style.transform = ''; d.className = 'on aviso-topo'; clearTimeout(tAviso); tAviso = setTimeout(() => d.className = '', 2200); }
function voltar() { if (nav.tela === 'tela') ir('modal', { aba: 'partes' }); else if (nav.tela === 'modal' || nav.tela === 'viagem') ir('corpo', { org: null }); else if (nav.tela === 'corpo' && estado.sistema) escolherSistema(null); }

/* ---------- mouse e teclado ---------- */
let pos = null, baixo = null, ult = 0;
const clicavel = m => m.userData.alfaA > .15 && (nav.tela === 'corpo' ? (estado.camada !== 'orgaos' || !estado.sistema || m.userData.sis === estado.sistema) && !(m.userData.org === 'pele' && estado.camada !== 'pele') : nav.tela === 'modal' ? m.userData.org !== 'pele' || estado.camada === 'pele' : nav.tela === 'tela' && m.userData.org === detalheDe(nav.org));
// vasos finos passam na frente de quase tudo: se há um órgão atrás, ele tem preferência
function pegar(x, y) { const m = selecionar(x, y, clicavel); return m?.userData.org === 'vasos' && nav.tela !== 'tela' && estado.sistema !== 'circulatorio' ? selecionar(x, y, k => k.userData.org !== 'vasos' && clicavel(k)) ?? m : m; }
function ligarMouse() {
  tela.addEventListener('pointermove', e => { pos = [e.clientX, e.clientY]; }); tela.addEventListener('pointerleave', () => { pos = null; realcar(null); if (!$('dica').classList.contains('aviso-topo')) $('dica').className = ''; });
  tela.addEventListener('pointerdown', e => { baixo = [e.clientX, e.clientY]; });
  tela.addEventListener('pointerup', e => { if (!baixo || Math.hypot(e.clientX - baixo[0], e.clientY - baixo[1]) > 6) { baixo = null; return; } baixo = null; clicar(e.clientX, e.clientY); });
  aCadaQuadro((dt, t) => {
    if (!pos || baixo || t - ult < .09 || !['corpo', 'modal'].includes(nav.tela)) return; ult = t; const m = pegar(pos[0], pos[1]), d = $('dica'); if (d.classList.contains('aviso-topo')) return;
    const o = m?.userData.org; realcar(o && o !== nav.org ? o : null); tela.style.cursor = o ? 'pointer' : 'grab'; if (!o || o === nav.org) { d.className = ''; return; } d.textContent = ORGAOS[o].nome; d.style.setProperty('--c', corDe(o)); d.className = 'on'; d.style.transform = `translate(${Math.min(pos[0] + 22, tamanho().W - 320)}px,${pos[1] + 18}px)`;
  });
}
export function clicar(x, y) { const m = pegar(x, y); if (!m) { if (nav.tela === 'modal') ir('corpo'); return null; } if (nav.tela === 'corpo' || (nav.tela === 'modal' && m.userData.org !== nav.org)) ir('modal', { org: m.userData.org }); else if (nav.tela === 'modal') ir('tela', { aba: 'partes', parte: null }); else if (nav.tela === 'tela' && nav.aba === 'partes') { const k = ORGAOS[nav.org].partes.findIndex(p => p.malha === m.userData.parte); if (k >= 0) escolherParte(k); } return m.userData.org; }
addEventListener('keydown', e => {
  if (e.target.matches('input[type=search]') || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return; const k = e.key;
  if (nav.tela === 'abertura') { if (['Enter', ' ', 'ArrowRight', 'PageDown'].includes(k) && !$('comecar').disabled) { e.preventDefault(); $('comecar').click(); } return; }
  if (nav.tela === 'carregando') return; const faixa = e.target.matches('input[type=range]');
  if (['ArrowRight', 'PageDown', 'ArrowLeft', 'PageUp'].includes(k) && !faixa) { e.preventDefault(); const d = k === 'ArrowRight' || k === 'PageDown' ? 1 : -1; if (nav.tela === 'viagem') andar(d); else if (nav.org) vizinho(d); else ir('modal', { org: ordem()[d > 0 ? 0 : ordem().length - 1] }); }
  else if (k === 'Escape') voltar(); else if (k === 'f' || k === 'F') cheia(); else if (k === 'm' || k === 'M') { mudo(!vida.mudo); textoVital(); } else if (k === 'r' || k === 'R') ocultarRep(!estado.semReprodutor); else if (k === 'o' || k === 'O') abrirLista(); else if ('1234'.includes(k) && nav.tela === 'corpo') camada(CAMADAS[+k - 1][0]);
});

/* ---------- início ---------- */
async function iniciar() {
  document.body.dataset.tela = 'abertura'; const b = $('comecar');
  try { iniciarCena(); } catch (e) { $('abertura').querySelector('p').textContent = 'Este navegador não conseguiu ligar o 3D (WebGL). Atualize o Chrome, o Edge ou o Firefox e ative a "aceleração de hardware" nas configurações.'; b.hidden = true; return; }
  const pausa = () => new Promise(r => setTimeout(r, 15)); await pausa(); await carregar('corpo'); nav.tela = 'abertura'; ir('abertura'); await pausa();
  for (const p of ['esqueleto', 'musculos', 'rim', 'olho', 'feminino']) { await carregar(p); await pausa(); } posicionarExtras(); mostrarCorpo();
  Object.entries(VIAGENS).forEach(([k, v]) => { const x = el(`<button class="bt viagem-bt" style="--c:${v.cor}"><i></i>${v.nome.replace('A viagem', 'Viagem')}</button>`); x.onclick = () => ir('viagem', { viagem: k, passo: 0 }); $('menu-viagens').append(x); });
  $('voltar').onclick = voltar; $('bt-lista').onclick = abrirLista; $('bt-ajustes').onclick = abrirAjustes; $('bt-som').onclick = () => { ligarSom(); mudo(!vida.mudo); textoVital(); }; $('bpm').oninput = e => { vida.bpm = +e.target.value; textoVital(); };
  addEventListener('pointerdown', ligarSom, { once: true }); addEventListener('keydown', ligarSom, { once: true }); ligarMouse(); b.disabled = false; b.textContent = 'Começar'; b.onclick = () => { ligarSom(); ir('corpo'); }; b.focus({ preventScroll: true });
}
window.__corpo = { nav, ir, estado, partes, porOrgao, caixas, ordem, clicar, camera, controles, medidor, qualidade, vida, contar, fluxosAtivos, manifesto, ORGAOS, VIAGENS, SISTEMAS, desl, trocarCamada, deslocamento, ferr };
iniciar();
