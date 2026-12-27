// Viagens do sangue, do ar e da urina: partículas em rotas reais + cenas do alvéolo e do néfron.
import * as THREE from 'three';
import { cena, aCadaQuadro } from './cena.js';
import { manifesto } from './corpo.js';
import { vida } from './som.js';
const R = manifesto.rotas, AZ = '#5b8dff', VM = '#ff4336', AM = '#ffd23f', CI = '#7fe3ff', CZ = '#b9b3aa';
const V = p => new THREE.Vector3(...p), rev = l => [...l].reverse(), curva = l => new THREE.CatmullRomCurve3(l.map(p => p.isVector3 ? p : V(p)), false, 'centripetal');
let semente = 7; const rnd = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
const fluxos = {}; const esferaG = new THREE.SphereGeometry(1, 12, 9), M = new THREE.Matrix4(), cA = new THREE.Color(), cB = new THREE.Color();

function fluxo(id, curvas, c0, c1 = c0, { n = 40, raio = .04, vel = .9, geo = esferaG, grupo = cena, espalha = .02 } = {}) {
  const tot = curvas.length * n, m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#fff', roughness: .35, emissive: '#fff', emissiveIntensity: 0, transparent: true }), tot);
  m.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=diffuseColor.rgb*.55;'); };
  m.frustumCulled = false; m.renderOrder = 8; m.visible = false; grupo.add(m); cA.set(c0); cB.set(c1);
  const info = []; curvas.forEach((c, k) => { const pts = c.getSpacedPoints(160), L = c.getLength(); for (let j = 0; j < n; j++) info.push({ pts, L, t: (j + rnd()) / n, d: [rnd() - .5, rnd() - .5, rnd() - .5].map(v => v * espalha * 2), e: .75 + rnd() * .5, i: k * n + j }); });
  for (const i of info) m.setColorAt(i.i, cA);
  fluxos[id] = { m, info, c0: cA.clone(), c1: cB.clone(), raio, vel, alvo: 0, k: 0, muda: c0 !== c1 };
}
const p = new THREE.Vector3(), qt = new THREE.Quaternion(), es = new THREE.Vector3(), cor = new THREE.Color(), eu = new THREE.Euler();
aCadaQuadro((dt, agora) => {
  for (const f of Object.values(fluxos)) {
    f.k += (f.alvo - f.k) * Math.min(1, dt * 5); f.m.visible = f.k > .02; if (!f.m.visible) continue;
    for (const i of f.info) {
      i.t = (i.t + dt * f.vel * (vida.bpm / 72) / i.L) % 1; const x = i.t * 160, a = Math.floor(x); p.lerpVectors(i.pts[a], i.pts[Math.min(160, a + 1)], x - a); p.x += i.d[0]; p.y += i.d[1]; p.z += i.d[2];
      const b = Math.min(1, Math.min(i.t, 1 - i.t) * 14); es.setScalar(f.raio * i.e * f.k * b * (f.zoom ?? 1)); qt.setFromEuler(eu.set(i.d[0] * 90 + agora, i.d[1] * 90, agora * .6)); f.m.setMatrixAt(i.i, M.compose(p, qt, es));
      if (f.muda) f.m.setColorAt(i.i, cor.lerpColors(f.c0, f.c1, THREE.MathUtils.smoothstep(i.t, .35, .65)));
    }
    f.m.instanceMatrix.needsUpdate = true; if (f.muda) f.m.instanceColor.needsUpdate = true;
  }
});

const G = { alveolo: new THREE.Group(), nefron: new THREE.Group() }; G.alveolo.position.x = 60; G.nefron.position.x = -60;
let pronto = false;
export function prepararViagens() {
  if (pronto) return; pronto = true; const baixo = l => l.filter(q => q[1] < .1);
  /* sangue */
  const pul = { d: [[-.45, 4.72, -.05], [-.75, 4.55, -.1]], e: [[.55, 4.72, -.05], [.8, 4.5, -.12]] };
  fluxo('volta', [...['d', 'e'].map(l => curva([...rev(baixo(R['veiaPerna-' + l])), ...rev(R.cavaInf), R.atrioD])), ...['d', 'e'].map(l => curva([...R['veiaPescoco-' + l], ...R.cavaSup, R.atrioD]))], AZ, AZ, { n: 60, raio: .055, vel: 2.2 });
  fluxo('direito', [curva([R.cavaSup[2], R.atrioD, R.valvaTr, R.ventriculoD, [.21, 4.4, .47], R.valvaPu])], AZ, AZ, { n: 46, raio: .034, vel: .5, espalha: .06 });
  fluxo('pulA', ['d', 'e'].map(l => curva([R.valvaPu, R.tronco, ...pul[l]])), AZ, AZ, { n: 34, raio: .036, vel: .6, espalha: .04 });
  const lob = (s, k) => Array.from({ length: k }, () => { const a = s * (.72 + rnd() * .3), y = 3.8 + rnd() * 1.3, z = -.35 + rnd() * .65; return curva([[s < 0 ? -.62 : .68, 4.62, -.1], [a * .95, (y + 4.6) / 2, z * .6], [a, y, z], [a * .9, (y + 4.35) / 2 - .05, z * .6 - .05], [s < 0 ? -.55 : .6, 4.38, -.14]]); });
  fluxo('capilar', [...lob(-1, 7), ...lob(1, 6)], AZ, VM, { n: 16, raio: .034, vel: .55, espalha: .03 });
  fluxo('pulV', ['d', 'e'].map(l => curva([l === 'd' ? [-.75, 4.38, -.16] : [.8, 4.35, -.16], l === 'd' ? [-.35, 4.4, -.14] : [.48, 4.4, -.1], R.atrioE])), VM, VM, { n: 28, raio: .036, vel: .5, espalha: .04 });
  fluxo('esquerdo', [curva([R.atrioE, R.valvaMi, R.ventriculoE, [.32, 4.3, .24], R.valvaAo])], VM, VM, { n: 40, raio: .034, vel: .5, espalha: .06 });
  const arco = [R.valvaAo, R.aortaAsc, [.05, 4.85, .15], [.1, 5.08, -.02], [.24, 5.02, -.24]];
  fluxo('aorta', [...['d', 'e'].map(l => curva([...arco, ...R.aortaDesc.slice(1), ...R.aortaAbd.slice(1), [l === 'd' ? -.15 : .25, .9, .15], ...baixo(R['arteriaPerna-' + l])])), ...['d', 'e'].map(l => curva([...arco.slice(0, 4), ...rev(R['arteriaPescoco-' + l])]))], VM, VM, { n: 64, raio: .055, vel: 2.4 });
  /* ar */
  const via = [[0, 6.92, 1.25], [0, 6.95, .8], [0, 6.92, .35], [0, 6.7, .02], [0, 6.4, -.02], [0, 6.1, .04], ...R.traqueia.slice(1)], ramos = [...lob(-1, 7), ...lob(1, 6)].map((c, k) => { const s = k < 7 ? -1 : 1, fim = c.getPoint(.5); return [...via, s < 0 ? R.bronquioD : R.bronquioE, [fim.x * .72, (fim.y + 4.5) / 2, fim.z * .5 - .08], fim.toArray()]; });
  fluxo('arEntra', ramos.map(curva), CI, CI, { n: 20, raio: .04, vel: 1.1, espalha: .05 }); fluxo('arSai', ramos.map(r => curva(rev(r))), CZ, CZ, { n: 20, raio: .04, vel: 1.1, espalha: .05 });
  /* urina */
  const ri = { d: [-.6, 2.2, -.14], e: [.62, 2.38, -.2] };
  fluxo('renalA', ['d', 'e'].map(l => curva([R.aortaAbd[0], R.aortaAbd[1], [l === 'd' ? -.2 : .26, 2.3, -.08], ri[l]])), VM, VM, { n: 30, raio: .035, vel: .8 });
  fluxo('renalV', ['d', 'e'].map(l => curva([ri[l], [l === 'd' ? -.3 : .2, 2.2, .06], [-.12, 2.3, .16], [-.14, 3.1, .17]])), AZ, AZ, { n: 30, raio: .032, vel: .8 });
  const bex = [-.01, .1, -.07]; fluxo('ureter', ['d', 'e'].map(l => curva([ri[l], ...R['ureter-' + l], bex])), AM, AM, { n: 34, raio: .034, vel: .7, espalha: .012 }); fluxo('bexiga', Array.from({ length: 6 }, (_, k) => curva([[Math.cos(k) * .22, .16, -.07 + Math.sin(k) * .2], [Math.cos(k + 1.4) * .16, .06, -.07 + Math.sin(k + 1.4) * .16], [Math.cos(k + 3) * .22, .14, -.07 + Math.sin(k + 3) * .2]])), AM, AM, { n: 12, raio: .032, vel: .12 });
  fluxo('uretra', [curva([bex, ...R.uretra])], AM, AM, { n: 34, raio: .03, vel: .5, espalha: .01 });
  alveolo(); nefron(); for (const g of Object.values(G)) { g.visible = false; cena.add(g); }
}
const tec = (c, o = 1, ex = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .35, clearcoat: .5, transparent: o < 1, opacity: o, side: 2, depthWrite: o >= .9, ...ex });
const tubo = (g, l, r, m) => { const t = new THREE.Mesh(new THREE.TubeGeometry(curva(l), 160, r, 18), m); g.add(t); return t; };
const ret = (a, b, n = 6) => Array.from({ length: n }, (_, k) => a.map((v, j) => v + (b[j] - v) * k / (n - 1)));
function alveolo() {
  const g = G.alveolo, parede = tec('#eba79c', .5), s = (r, x, y, z, m = tec('#d98f86', 1)) => { const e = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), m); e.position.set(x, y, z); g.add(e); };
  const casca = new THREE.Mesh(new THREE.SphereGeometry(2, 72, 48, Math.PI, Math.PI), tec('#e59b90', 1)); casca.position.z = 0; g.add(casca); const frente = new THREE.Mesh(new THREE.TorusGeometry(2, .07, 16, 100), tec('#f3c0b4')); g.add(frente); void parede;
  for (const [r, x, y, z] of [[1.5, -2.7, 1.5, -1.6], [1.35, 2.6, 1.7, -1.7], [1.4, -.9, 2.7, -2.4], [1.3, 1.3, 2.9, -2.5], [1.2, -3.1, -.6, -2.2], [1.2, 3.1, -.4, -2.3]]) s(r, x, y, z);
  const cap = Array.from({ length: 22 }, (_, k) => { const a = Math.PI * (1.12 + .76 * k / 21); return [Math.cos(a) * 2.62, Math.sin(a) * 2.62, .1]; }); const linha = [[-5.4, .9, -.2], [-3.9, .1, 0], ...cap, [3.9, .1, 0], [5.4, .9, -.2]];
  tubo(g, linha, .54, tec('#d86a62', .26));
  const hem = new THREE.SphereGeometry(1, 20, 14); { const a = hem.attributes.position; for (let k = 0; k < a.count; k++) { const r = Math.hypot(a.getX(k), a.getZ(k)); a.setY(k, a.getY(k) * (.2 + .22 * r * r)); } hem.computeVertexNormals(); }
  fluxo('hemacias', [curva(linha)], '#7d3fa0', '#ff3b30', { n: 20, raio: .34, vel: 1.1, geo: hem, grupo: g, espalha: .06 });
  const raioP = (k, d) => { const a = Math.PI * (1.2 + .6 * k / 13), x = Math.cos(a), y = Math.sin(a), i = [x * .5 + (rnd() - .5) * .8, .2 + rnd() * .9, .1], f = [x * 2.55, y * 2.55, .15], l = [i, [x * 1.4, y * 1.4, .15], f]; return curva(d ? l : rev(l)); };
  fluxo('o2', Array.from({ length: 14 }, (_, k) => raioP(k, true)), '#3df08a', '#3df08a', { n: 3, raio: .095, vel: .85, grupo: g, espalha: .08 }); fluxo('co2', Array.from({ length: 13 }, (_, k) => raioP(k + .5, false)), '#cfc8bb', '#cfc8bb', { n: 3, raio: .095, vel: .8, grupo: g, espalha: .08 });
}
function nefron() {
  const g = G.nefron, nov = [], c = [-2.6, 2.4, 0]; for (let k = 0; k <= 90; k++) { const a = k / 90 * Math.PI * 2, r = .62 + .2 * Math.sin(a * 9); nov.push([c[0] + r * Math.sin(a * 5) * Math.cos(a * 2), c[1] + r * Math.cos(a * 5), c[2] + r * Math.sin(a * 5) * Math.sin(a * 2 + 1)]); }
  tubo(g, nov, .12, tec('#d63a30')); const ent = [[-5.2, 3.7, -.2], [-4.3, 3.6, 0], [-3.4, 3.1, 0], nov[0]], sai = [nov[45], [-3.3, 1.9, .1], [-4.2, 1.2, .1], [-3.6, .2, -.3], [-1.6, .1, -.5]]; tubo(g, ent, .2, tec('#cf3a30')); tubo(g, sai, .15, tec('#cf3a30'));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1.18, 48, 32), tec('#f0c79a', .24)); cap.position.set(...c); g.add(cap);
  const tb = [[-1.5, 2.4, 0], [-.9, 2.5, 0], [-.6, 3.1, .3], [-.1, 3.2, -.1], [.1, 2.5, -.3], [.6, 2.4, .2], [.8, 3, .3], [1.2, 2.8, 0], [1.15, 1.6, 0], ...ret([1.1, .8, 0], [1.1, -2.6, 0]), [1.35, -3.15, 0], [1.75, -3.15, 0], ...ret([2, -2.6, 0], [2, .8, 0]), [2.05, 1.7, 0], [2.3, 2.4, .3], [2.8, 2.7, 0], [3, 2.1, -.2], [3.4, 2.2, .1], [4, 2.5, 0]], col = [[4.1, 3.4, 0], ...ret([4.1, 2.4, 0], [4.1, -3.9, 0], 8)];
  tubo(g, tb, .2, tec('#f0c27a', .34)); tubo(g, col, .32, tec('#e6b45c', .36));
  const vz = [[-1.6, .1, -.5], [-.3, .9, -.55], [.35, .3, -.35], [.55, -1.4, -.2], [.6, -3.4, 0], [1.55, -3.95, 0], [2.5, -3.4, 0], [2.6, -1.2, -.1], [2.7, .7, -.4], [3.1, 1.2, -.7], [5.2, 1.3, -.7]]; tubo(g, vz, .16, tec('#a94a78', .7));
  const op = { grupo: g }; fluxo('nfSangue', [curva([...ent, ...nov.slice(1, 45), ...sai])], '#ff4336', '#ff4336', { n: 60, raio: .09, vel: 1.2, ...op, espalha: .02 });
  fluxo('nfFiltra', Array.from({ length: 16 }, () => { const a = rnd() * 6.28, b = rnd() * 3.1, d = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; return curva([d.map((v, j) => c[j] + v * .7), d.map((v, j) => c[j] + v * 1.02), [-1.55, 2.4, 0]]); }), AM, AM, { n: 3, raio: .06, vel: .6, ...op });
  fluxo('nfUrina', [curva([...tb, ...col.slice(1)])], AM, AM, { n: 90, raio: .07, vel: 1.1, ...op, espalha: .06 }); fluxo('nfAgua', [curva(tb)], '#57c8ff', '#57c8ff', { n: 46, raio: .06, vel: 1, ...op, espalha: .07 });
  const para = [[1.1, .6, 0, .42, .4, -.32], [1.1, -.4, 0, .5, -.6, -.25], [1.1, -1.5, 0, .55, -1.7, -.2], [1.1, -2.4, 0, .6, -2.6, -.1], [2, -1.8, 0, 2.55, -1.9, -.05], [2, -.6, 0, 2.6, -.7, -.12], [2, .5, 0, 2.7, .4, -.35], [.1, 2.6, -.3, -.3, 1, -.5]]; fluxo('nfVolta', para.map(q => curva([q.slice(0, 3), [(q[0] + q[3]) / 2, q[1] + .05, .12], q.slice(3)])), '#57c8ff', '#57c8ff', { n: 5, raio: .06, vel: .45, ...op });
}

/* o que cada passo mostra: câmera, órgãos, fluxos, etiquetas */
const cor_ = ['coracao'], S = (o) => o;
export const ROTEIRO = {
  sangue: [
    S({ alvo: [0, -.2, 0], alt: 17.5, az: .25, orgs: ['vasos:veias', 'vasos:veias-cavas', ...cor_], fl: ['volta'] }),
    S({ alvo: [.18, 4.3, .25], alt: 1.9, az: -.25, orgs: cor_, fl: ['direito'], rot: [['Átrio direito', R.atrioD], ['Valva tricúspide', R.valvaTr], ['Ventrículo direito', R.ventriculoD]] }),
    S({ alvo: [.05, 4.6, 0], alt: 3.3, az: 0, orgs: [...cor_, 'vasos:arterias-pulmonares', 'pulmoes'], fl: ['direito', 'pulA'], rot: [['Tronco pulmonar', R.tronco], ['Artéria pulmonar', [.72, 4.6, -.1]]] }),
    S({ alvo: [0, 4.4, 0], alt: 3.2, az: .1, orgs: ['pulmoes', 'vasos:arterias-pulmonares', 'vasos:veias-pulmonares'], fl: ['pulA', 'capilar', 'pulV'] }),
    S({ alvo: [.15, 4.35, 0], alt: 2.3, az: .35, orgs: [...cor_, 'vasos:veias-pulmonares'], fl: ['pulV', 'esquerdo'], rot: [['Átrio esquerdo', R.atrioE], ['Valva mitral', R.valvaMi], ['Ventrículo esquerdo', R.ventriculoE]] }),
    S({ alvo: [.12, 4.5, .1], alt: 2.6, az: .15, orgs: [...cor_, 'vasos:aorta'], fl: ['esquerdo', 'aorta'], rot: [['Aorta', R.arco], ['Valva aórtica', R.valvaAo]] }),
    S({ alvo: [0, -.2, 0], alt: 17.5, az: -.25, orgs: ['vasos:arterias', 'vasos:aorta', ...cor_], fl: ['aorta'] }),
    S({ alvo: [0, -.2, 0], alt: 17.5, az: .2, orgs: ['vasos', ...cor_, 'pulmoes'], fl: ['volta', 'direito', 'pulA', 'capilar', 'pulV', 'esquerdo', 'aorta'] }),
  ],
  ar: [
    S({ alvo: [0, 6.9, .4], alt: 3.2, az: .95, orgs: ['laringe', 'lingua', 'traqueia'], fl: ['arEntra'], rot: [['Nariz', [0, 6.93, 1.0]], ['Cavidade nasal', [0, 6.95, .5]]] }),
    S({ alvo: [0, 6.3, .1], alt: 2, az: .8, orgs: ['laringe', 'lingua', 'traqueia'], fl: ['arEntra'], rot: [['Faringe', [0, 6.6, 0]], ['Epiglote', [0, 6.3, .12]], ['Laringe', [0, 6.05, .15]]] }),
    S({ alvo: [0, 5.4, 0], alt: 2.6, az: .45, orgs: ['laringe', 'traqueia', 'pulmoes'], fl: ['arEntra'], rot: [['Traqueia', R.traqueia[3]]] }),
    S({ alvo: [0, 4.5, 0], alt: 3.4, az: .15, orgs: ['traqueia', 'pulmoes'], fl: ['arEntra'], rot: [['Brônquio direito', R.bronquioD], ['Brônquio esquerdo', R.bronquioE]] }),
    S({ alvo: [60, 0, 0], alt: 7.6, az: .12, cena: 'alveolo', fl: ['hemacias', 'o2', 'co2'], rot: [['Alvéolo', [58.9, 1.5, -.8]], ['Oxigênio entra no sangue', [60.9, -1.75, .1]], ['Gás carbônico sai', [59.3, -1.2, .1]], ['Capilar', [62.4, -1.0, .2]]] }),
    S({ alvo: [0, 5, .1], alt: 5.6, az: .55, orgs: ['traqueia', 'pulmoes', 'laringe'], sol: ['diafragma'], fl: ['arSai'], rot: [['Diafragma', [.6, 3.6, .5]]] }),
  ],
  urina: [
    S({ alvo: [0, 2.3, 0], alt: 3, az: .1, orgs: ['rins', 'vasos:aorta', 'vasos:veias-cavas'], fl: ['renalA', 'renalV'], rot: [['Artéria renal', [.3, 2.32, -.06]], ['Rim direito', [-.7, 2.2, 0]], ['Rim esquerdo', [.75, 2.4, 0]]] }),
    S({ alvo: [-62.6, 2.4, 0], alt: 3.6, az: .15, cena: 'nefron', fl: ['nfSangue', 'nfFiltra', 'nfUrina'], rot: [['Artéria que chega', [-64.2, 3.55, 0]], ['Glomérulo', [-62.7, 2.7, .5]], ['Cápsula', [-62.2, 1.35, .2]], ['Túbulo', [-60.7, 3, .2]]] }),
    S({ alvo: [-59.4, -.3, 0], alt: 9, az: .1, cena: 'nefron', fl: ['nfSangue', 'nfFiltra', 'nfUrina', 'nfAgua', 'nfVolta'], rot: [['Glomérulo', [-62.7, 2.7, .5]], ['Água e glicose voltam', [-59.3, -1.6, 0]], ['Capilar', [-57.4, -1.2, 0]], ['Ducto coletor: urina', [-55.9, -2.2, .2]]] }),
    S({ alvo: [0, 1.35, 0], alt: 3.8, az: .2, orgs: ['rins', 'ureteres', 'bexiga'], fl: ['ureter'], rot: [['Ureter', R['ureter-e'][6]], ['Rim', [-.7, 2.2, 0]]] }),
    S({ alvo: [0, .15, -.05], alt: 1.7, az: .3, orgs: ['bexiga', 'ureteres'], fl: ['ureter', 'bexiga'], rot: [['Bexiga', [-.2, .15, .1]], ['Ureter', [.32, .3, -.25]]] }),
    S({ alvo: [0, -.2, .1], alt: 2.4, az: .85, orgs: ['bexiga', 'uretra'], fl: ['bexiga', 'uretra'], rot: [['Bexiga', [0, .15, .1]], ['Uretra', R.uretra[2]]] }),
  ],
};
export function ligarFluxos(ids, cenaNome, alt) { for (const [k, f] of Object.entries(fluxos)) { f.alvo = ids.includes(k) ? 1 : 0; if (f.alvo && !cenaNome) f.zoom = THREE.MathUtils.clamp(alt / 6, .62, 1.5); } for (const [k, g] of Object.entries(G)) g.visible = k === cenaNome; }
export const fluxosAtivos = () => Object.entries(fluxos).filter(([, f]) => f.alvo).map(([k]) => k);
