// Carrega os modelos embutidos e controla aparência: camadas, destaque, separação e corte.
import * as THREE from 'three';
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { cena, registrarSelecao, aCadaQuadro, calmo } from './cena.js';
import { criarMaterial, comuns } from './materiais.js';
import { SISTEMAS } from './dados/orgaos.js';
import { ritmo } from './som.js';

export const manifesto = JSON.parse(document.getElementById('manifesto').textContent);
export const partes = [];                 // todas as malhas
export const porOrgao = {};               // org -> [malha]
export const caixas = {};                 // org -> Box3
const DETALHE = { rins: 'rim', olhos: 'olho' };
export const sistemaDe = {}; for (const [s, d] of Object.entries(SISTEMAS)) for (const o of d.orgaos) sistemaDe[o] = s;
sistemaDe.rim = 'excretor'; sistemaDe.olho = 'nervoso';

export async function carregar(pacote) {
  await MeshoptDecoder.ready;
  const no = document.getElementById('pac-' + pacote), b64 = atob(no.textContent.trim()), gz = new Uint8Array(b64.length); for (let i = 0; i < gz.length; i++) gz[i] = b64.charCodeAt(i);
  no.remove(); const bin = gunzipSync(gz);
  for (const it of manifesto.pacotes[pacote]) {
    const q = new Uint8Array(it.nv * 8), ix = new Uint8Array(it.ni * 4);
    MeshoptDecoder.decodeVertexBuffer(q, it.nv, 8, bin.subarray(it.vo, it.vo + it.vl)); MeshoptDecoder.decodeIndexBuffer(ix, it.ni, 4, bin.subarray(it.io, it.io + it.il));
    const u = new Uint16Array(q.buffer), p = new Float32Array(it.nv * 3), i = new Uint32Array(ix.buffer), s = it.e / 65535;
    for (let v = 0; v < it.nv; v++) for (let j = 0; j < 3; j++) p[v * 3 + j] = it.min[j] + u[v * 4 + j] * s;
    criarMalha(it.org, it.parte, p, i);
  }
}
const SEM_CORTE = new Set(['piramides', 'papilas', 'hilo', 'valvas', 'musculos-papilares', 'bronquios', 'cristalino', 'nervo-optico', 'corpo-caloso', 'tronco-encefalico', 'aorta', 'tronco-pulmonar']);
function criarMalha(org, parte, p, i) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(i, 1)); g.computeVertexNormals();
  // concavidade: escurece sulcos e dobras
  const n = g.attributes.normal.array, c = new Float32Array(p.length / 3), k = new Uint8Array(c.length);
  for (let t = 0; t < i.length; t += 3) for (let e = 0; e < 3; e++) { const a = i[t + e], b = i[t + (e + 1) % 3], x = p[b * 3] - p[a * 3], y = p[b * 3 + 1] - p[a * 3 + 1], z = p[b * 3 + 2] - p[a * 3 + 2], l = Math.hypot(x, y, z) || 1; const f = (n[a * 3] * x + n[a * 3 + 1] * y + n[a * 3 + 2] * z) / l; c[a] -= f; c[b] += (n[b * 3] * x + n[b * 3 + 1] * y + n[b * 3 + 2] * z) / l; k[a]++; k[b]++; }
  for (let v = 0; v < c.length; v++) c[v] = k[v] ? Math.max(-1, Math.min(.5, c[v] / k[v] * 2.4)) : 0;
  g.setAttribute('cav', new THREE.BufferAttribute(c, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, criarMaterial(org, parte));
  Object.assign(m.userData, { org, parte, sis: sistemaDe[org], fant: 0, fantA: 0, alfa: 0, alfaA: 0, bri: 0, briA: 0, sep: new THREE.Vector3(), base: new THREE.Vector3(), centro: g.boundingBox.getCenter(new THREE.Vector3()), escala: 1 });
  m.material.userData.u.uTinta.value.set(SISTEMAS[m.userData.sis]?.cor ?? '#fff'); m.visible = false;
  m.userData.inteira = SEM_CORTE.has(parte); cena.add(m); partes.push(m); (porOrgao[org] ??= []).push(m); (caixas[org] ??= new THREE.Box3()).union(g.boundingBox); registrarSelecao(m);
  if (org === 'pele' && parte === 'pele') { // só a camada da frente da pele translúcida aparece
    const mm = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, clippingPlanes: m.material.clippingPlanes }), pre = new THREE.Mesh(g, mm); pre.renderOrder = 20; m.renderOrder = 21; pele.pre = pre; cena.add(pre); pre.visible = false;
  }
}
const pele = {};

/* ---- posicionamento dos pacotes extras ---- */
export function posicionarExtras() {
  for (const m of partes) { const t = caixas[m.userData.org].getSize(new THREE.Vector3()).length(); m.material.userData.u.uEsc.value = m.userData.org === 'pulmoes' ? 1 : Math.min(6, Math.max(1, 1.5 / t)); }
  const mover = (org, v) => { for (const m of porOrgao[org] ?? []) m.userData.base.copy(v); if (caixas[org]) caixas[org].translate(v); };
  const pelve = new THREE.Vector3(0, .42, -.2); mover('utero', pelve); mover('ovarios', pelve);
  mover('rim', caixas.rins ? new THREE.Vector3(.62, 2.37, -.2) : pelve);
}

/* ---- estado visual ---- */
export const estado = { camada: 'orgaos', sistema: null, genero: 'm', semReprodutor: localStorage.getItem('ocultarReprodutor') === '1' };
const femininos = new Set(['utero', 'ovarios']), masculinos = new Set(['testiculos', 'prostata']);
export const permitido = org => !(estado.semReprodutor && (femininos.has(org) || masculinos.has(org)));
const daCamada = (m, c) => {
  const { org, parte } = m.userData;
  if (org === 'rim' || org === 'olho') return false;
  if (c === 'pele') return org === 'pele' || (org === 'olhos' && parte !== 'musculos-do-olho');
  if (c === 'musculos') return org === 'musculos' || org === 'esqueleto' || (org === 'olhos' && parte !== 'musculos-do-olho');
  if (c === 'esqueleto') return org === 'esqueleto';
  if (org === 'musculos' || org === 'esqueleto' || org === 'pele') return false;
  if (femininos.has(org)) return estado.genero === 'f' && permitido(org);
  if (masculinos.has(org)) return estado.genero === 'm' && permitido(org);
  return true;
};
const silhueta = m => m.userData.org === 'pele' && m.userData.parte === 'pele';
const por_ = (m, alfa, fant = 0, bri = 0) => { const u = m.userData; u.alfaA = alfa; u.fantA = fant; u.briA = bri; };

/* visão geral do corpo */
export function mostrarCorpo(foco = null) {
  separar(null, 0); cortar(null, 0);
  const c = estado.camada, s = estado.sistema;
  for (const m of partes) {
    const { org } = m.userData; let on = daCamada(m, c);
    if (silhueta(m) && c !== 'pele') { por_(m, c === 'musculos' ? 0 : .55, 1); continue; }
    if (!on) { por_(m, 0, m.userData.fantA); continue; }
    if (foco) por_(m, org === foco ? 1 : c === 'orgaos' ? (m.userData.org === 'vasos' ? .25 : .45) : .6, org === foco ? 0 : 1, 0);
    else if (s && c === 'orgaos') por_(m, m.userData.sis === s ? 1 : m.userData.org === 'vasos' ? .2 : .55, m.userData.sis === s ? 0 : 1);
    else por_(m, 1, 0);
  }
}
/* só o órgão (tela do órgão) */
export const detalheDe = org => DETALHE[org] ?? org;
// órgãos vizinhos, em transparência, para situar o que está na tela
const VIZINHOS = { utero: ['ovarios'], ovarios: ['utero'], suprarrenais: ['rins'], ureteres: ['rins', 'bexiga'], bexiga: ['ureteres'], uretra: ['bexiga'], vesicula: ['figado'], tireoide: ['traqueia', 'laringe'], testiculos: ['bexiga'], prostata: ['bexiga'], pancreas: ['intestino-delgado:duodeno', 'vesicula'], laringe: ['traqueia'], esofago: ['estomago'], traqueia: ['pulmoes:bronquios'] };
export function mostrarSo(org, parteFoco = null) {
  for (const m of partes) { const u = m.userData; if (u.org !== org) { const viz = VIZINHOS[org]; if (org === 'musculos' && u.org === 'esqueleto') { por_(m, 1, 0); continue; } if (viz && (viz.includes(u.org) || viz.includes(u.org + ':' + u.parte))) { por_(m, .34, 1); continue; } por_(m, 0, u.fantA); continue; } const longe = parteFoco && u.parte !== parteFoco; por_(m, longe ? .5 : 1, longe ? 1 : 0, parteFoco && !longe ? .35 : 0); }
}
/* órgão dentro de um sistema (abas) */
export function mostrarConexao(org, sistema) {
  separar(null, 0); cortar(null, 0);
  const fem = femininos.has(org);
  for (const m of partes) {
    const u = m.userData;
    if (u.org === 'rim' || u.org === 'olho') { por_(m, 0, u.fantA); continue; }
    if (silhueta(m)) { por_(m, org === 'pele' ? .95 : .4, 1); continue; }
    if (u.org === org) { const camada = org === 'musculos' || org === 'esqueleto' || org === 'pele' || org === 'diafragma'; por_(m, camada && org !== 'diafragma' ? (u.parte === 'cabelo' ? 0 : .42) : 1, camada && org !== 'diafragma' ? 1 : 0, org === 'vasos' ? 0 : .28); continue; }
    if (u.sis === sistema && !(femininos.has(u.org) || masculinos.has(u.org))) { por_(m, 1, 0); continue; }
    por_(m, 0, u.fantA);
  }
  void fem;
}
/* viagens: órgãos do caminho translúcidos */
export function mostrarViagem(orgs, solidos = []) {
  separar(null, 0); cortar(null, 0);
  for (const m of partes) { const u = m.userData; if (silhueta(m)) por_(m, .42, 1); else if (solidos.includes(u.org)) por_(m, 1, 0); else if (orgs.includes(u.org) || orgs.includes(u.org + ':' + u.parte)) por_(m, u.org === 'vasos' ? 1 : .8, 1, u.org === 'vasos' ? .3 : 0); else por_(m, 0, u.fantA); }
}
export function esconderTudo() { for (const m of partes) por_(m, 0, m.userData.fantA); }
export function realcar(org) { for (const m of partes) m.userData.hover = org && m.userData.org === org; }

/* ---- separar partes e cortar ---- */
const SEP = { olho: { cornea: [0, 0, .62], iris: [0, 0, .43], cristalino: [0, 0, .27], 'humor-vitreo': [0, 0, .05], retina: [0, 0, -.17], coroide: [0, 0, -.38], esclera: [0, 0, -.62], 'nervo-optico': [0, 0, -.85], 'musculos-do-olho': [0, 0, -1.05] }, rim: { capsula: [0, 0, .75], cortex: [0, 0, -.75], colunas: [0, 0, -.25], piramides: [.15, 0, .28], papilas: [-.4, 0, .28], hilo: [-.75, 0, 0] }, coracao: { valvas: [0, .62, .35], 'musculos-papilares': [.35, -.5, .5], aorta: [.05, .95, -.05], 'tronco-pulmonar': [.3, .8, .45], coronarias: [0, .1, .95], 'veias-cardiacas': [0, -.1, -.95], 'ventriculo-direito': [-.42, -.12, .4], 'ventriculo-esquerdo': [.55, -.18, -.1], 'atrio-direito': [-.72, .25, 0], 'atrio-esquerdo': [.05, .5, -.55] }, encefalo: { 'substancia-branca': [0, 0, 0], 'corpo-caloso': [0, .95, 0], 'lobo-frontal': [0, .15, .75], 'lobo-parietal': [0, .6, -.1], 'lobo-temporal': [0, -.42, .3], 'lobo-occipital': [0, 0, -.75], cerebelo: [0, -.55, -.55], 'tronco-encefalico': [0, -.75, 0] } };
let sepOrg = null, sepK = 0, sepAtual = 0;
export function separar(org, k) { if (org) sepOrg = org; sepK = k; }
export function caixaSeparada(org, k) { const b = new THREE.Box3(), t = new THREE.Vector3(); for (const m of porOrgao[org]) b.union(m.geometry.boundingBox.clone().translate(deslocamento(m, t).multiplyScalar(k).add(m.userData.base))); return b; }
let corteOrg = null; const corteZ = { v: 0, a: 0 };
export function cortar(org, k) { if (org) corteOrg = org; corteZ.a = k; }
const tmp = new THREE.Vector3(), cOrg = new THREE.Vector3();
export function deslocamento(m, alvo = tmp) { // vetor de separação da peça
  const { org, parte, centro, base } = m.userData, fixo = SEP[org]?.[parte]; if (fixo) return alvo.set(...fixo);
  caixas[org].getCenter(cOrg).sub(base); const t = caixas[org].getSize(new THREE.Vector3()).length(); alvo.copy(centro).sub(cOrg); if (alvo.length() < .04) alvo.set(0, 0, 1); return alvo.normalize().multiplyScalar(t * .26);
}

/* ---- troca de camada com "scanner" ---- */
const varredura = { on: false, y: 0, de: null }; const topo = 8.7, base = -9;
const anel = new THREE.Group(); {
  const g = new THREE.RingGeometry(3.7, 3.76, 96), d = new THREE.CircleGeometry(3.7, 96), c = '#9fe8dc';
  anel.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, side: 2, transparent: true, opacity: .95, toneMapped: false })), new THREE.Mesh(d, new THREE.MeshBasicMaterial({ color: c, side: 2, transparent: true, opacity: .07, depthWrite: false, toneMapped: false })));
  anel.rotation.x = -Math.PI / 2; anel.renderOrder = 30; anel.visible = false; cena.add(anel);
}
const saindo = new Set(), entrando = new Set();
export function trocarCamada(nova, dur = 2.2) {
  if (nova === estado.camada) return; terminarVarredura();
  const antes = new Map(partes.map(m => [m, m.userData.alfaA > 0 ? [m.userData.alfaA, m.userData.fantA] : null]));
  estado.camada = nova; if (nova !== 'orgaos') estado.sistema = null; mostrarCorpo();
  if (calmo || document.hidden) return;
  for (const m of partes) {
    const u = m.userData, a = antes.get(m), d = u.alfaA > 0;
    if (a && !d) { saindo.add(m); [u.alfaA, u.fantA] = a; } else if (!a && d) { entrando.add(m); u.alfa = u.alfaA; u.fant = u.fantA; }
  }
  Object.assign(varredura, { on: true, y: topo, vel: (topo - base) / dur });
}
function terminarVarredura() { if (!varredura.on) return; varredura.on = false; anel.visible = false; for (const m of saindo) { m.userData.alfaA = m.userData.alfa = 0; } for (const m of partes) livre(m); saindo.clear(); entrando.clear(); }
const livre = m => m.material.userData.plano.set(tmp.set(0, 1, 0), 1e4);

/* ---- chão ---- */
{
  const g = new THREE.Group(), mt = o => new THREE.MeshBasicMaterial({ color: '#8fb7b3', transparent: true, opacity: o, side: 2, depthWrite: false }); g.rotation.x = -Math.PI / 2; g.position.y = -8.86;
  g.add(new THREE.Mesh(new THREE.RingGeometry(3.9, 3.93, 128), mt(.5)), new THREE.Mesh(new THREE.RingGeometry(3.2, 3.215, 128), mt(.25)));
  const t = []; for (let k = 0; k < 72; k++) { const a = k / 72 * Math.PI * 2, r = k % 6 ? 4.08 : 4.22; t.push(Math.cos(a) * 3.98, Math.sin(a) * 3.98, 0, Math.cos(a) * r, Math.sin(a) * r, 0); }
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(t, 3)), new THREE.LineBasicMaterial({ color: '#8fb7b3', transparent: true, opacity: .4 }))); cena.add(g); corpoChao = g;
}
var corpoChao; export const chao = () => corpoChao;

/* ---- animação ---- */
const ESCURO = new THREE.Color('#050404'), CLARO = new THREE.Color('#eef4ea'); const pivoC = new THREE.Vector3(.2, 4.25, .25), pivoP = new THREE.Vector3(0, 5.2, -.2), esc = new THREE.Vector3();
aCadaQuadro((dt) => {
  const s = 1 - Math.exp(-dt * 6), { batida, ar, fase } = ritmo(dt); comuns.uTempo.value = fase;
  sepAtual += (sepK - sepAtual) * s; corteZ.v += (corteZ.a - corteZ.v) * s;
  if (varredura.on) { varredura.y -= varredura.vel * dt; anel.visible = true; anel.position.y = varredura.y; for (const m of saindo) m.material.userData.plano.set(tmp.set(0, -1, 0), varredura.y); for (const m of entrando) m.material.userData.plano.set(tmp.set(0, 1, 0), -varredura.y); if (varredura.y < base) terminarVarredura(); }
  for (const m of partes) {
    const u = m.userData, un = m.material.userData.u;
    u.alfa += (u.alfaA - u.alfa) * s; u.fant += (u.fantA - u.fant) * s; u.bri += ((u.hover ? .55 : 0) + u.briA - u.bri) * s * 1.6;
    if (Math.abs(u.alfa - u.alfaA) < .004) u.alfa = u.alfaA; if (Math.abs(u.fant - u.fantA) < .004) u.fant = u.fantA;
    m.visible = u.alfa > .004; if (!m.visible) { if (m === pele.dona) pele.pre.visible = false; continue; }
    un.uAlfa.value = u.alfa; un.uFant.value = u.fant; un.uBrilho.value = u.bri;
    const translucido = u.fant > .02 || u.alfa < .98 || un.uVidro.value > 0; m.material.transparent = translucido; m.material.depthWrite = u.fant < .5 && un.uVidro.value === 0;
    if (!silhueta(m)) m.renderOrder = translucido ? (un.uVidro.value ? 6 : 5) : 0;
    if (u.parte === 'cristalino') { const k = u.org === 'olho' ? Math.min(1, Math.max(sepAtual * 3, corteZ.v * 4)) : 0; m.material.color.lerpColors(ESCURO, CLARO, k); un.uVidro.value = .97 - .55 * k; }
    un.uPulso.value = u.org === 'vasos' ? .55 : 0;
    u.sep.set(0, 0, 0); if (sepAtual > .001 && u.org === sepOrg) deslocamento(m, u.sep).multiplyScalar(sepAtual);
    esc.set(1, 1, 1); let piv = null;
    if (u.org === 'coracao') { const atr = u.parte.startsWith('atrio'), k = atr ? batida.atrio * .05 : batida.ventriculo * .065; esc.setScalar(1 - k); piv = pivoC; }
    else if (u.org === 'pulmoes') { esc.set(1 + ar * .035, 1 + ar * .035, 1 + ar * .05); piv = pivoP; }
    else if (u.org === 'diafragma') { esc.set(1, 1 - ar * .09, 1); piv = tmp.set(0, 1.9, 0); }
    m.scale.copy(esc); m.position.copy(u.base).add(u.sep); if (piv) { m.position.x += piv.x * (1 - esc.x); m.position.y += piv.y * (1 - esc.y); m.position.z += piv.z * (1 - esc.z); }
    const pc = m.material.userData.corte; if (corteZ.v > .002 && u.org === corteOrg && !u.inteira) { const b = caixas[u.org]; pc.set(tmp.set(0, 0, -1), b.max.z + .02 - (b.max.z - b.min.z) * corteZ.v); } else pc.constant = 1e4;
  }
  if (pele.pre) { const d = porOrgao.pele.find(silhueta); pele.dona = d; pele.pre.visible = d.visible && d.userData.fant > .5; }
});
