// Prepara os modelos 3D: escolhe peças, alinha, suaviza, simplifica e comprime.
// Saída: gerado/<pacote>.bin.gz + gerado/manifesto.json
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const RAIZ = path.resolve(import.meta.dirname, '..');
const ORIG = path.join(RAIZ, 'modelos-originais');
const SAIDA = path.join(RAIZ, 'gerado');
fs.mkdirSync(SAIDA, { recursive: true });
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;

/* ---------- leitura ---------- */
const tsv = f => fs.readFileSync(path.join(ORIG, f), 'utf8').split(/\r?\n/).filter(Boolean).map(l => l.split('\t'));
const nome = {}, conceito = {};
for (const [id, n] of tsv('catalogo.tsv')) nome[id] = n;
for (const t of ['isa', 'partof']) for (const [c, n, e] of tsv(`tabelas/${t}_element_parts.txt`))
  if (c.startsWith('FMA')) (conceito[n.toLowerCase()] ??= new Set()).add(e);
const arquivo = {};
for (const d of ['isa', 'partof']) for (const f of fs.readdirSync(path.join(ORIG, d), { recursive: true }))
  if (f.endsWith('.obj')) arquivo[path.basename(f, '.obj')] = path.join(ORIG, d, f);

// mm (x: esquerda+, y: costas+, z: cima+)  ->  mundo (y: cima, z: frente)
const mundo = (x, y, z) => [x / 100, (z - 800) / 100, -(y + 100) / 100];

function lerObj(id) {
  if (!arquivo[id]) throw new Error('sem arquivo ' + id);
  const V = [], F = [];
  for (const l of fs.readFileSync(arquivo[id], 'latin1').split('\n')) {
    if (l.startsWith('v ')) { const p = l.trim().split(/\s+/); V.push(...mundo(+p[1], +p[2], +p[3])); }
    else if (l.startsWith('f ')) {
      const p = l.trim().split(/\s+/).slice(1).map(s => parseInt(s) - 1);
      for (let i = 2; i < p.length; i++) F.push(p[0], p[i - 1], p[i]);
    }
  }
  return soldar({ p: Float32Array.from(V), i: Uint32Array.from(F) });
}
function soldar({ p, i }) {
  const m = new Map(), P = [], R = new Uint32Array(p.length / 3);
  for (let v = 0; v < R.length; v++) {
    const k = `${Math.round(p[v * 3] * 2e4)},${Math.round(p[v * 3 + 1] * 2e4)},${Math.round(p[v * 3 + 2] * 2e4)}`;
    let r = m.get(k); if (r === undefined) { r = P.length / 3; m.set(k, r); P.push(p[v * 3], p[v * 3 + 1], p[v * 3 + 2]); }
    R[v] = r;
  }
  const I = [];
  for (let t = 0; t < i.length; t += 3) { const a = R[i[t]], b = R[i[t + 1]], c = R[i[t + 2]]; if (a !== b && b !== c && a !== c) I.push(a, b, c); }
  return { p: Float32Array.from(P), i: Uint32Array.from(I) };
}
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const cacheGlb = {};
async function glb(arq) {
  if (cacheGlb[arq]) return cacheGlb[arq];
  const doc = await io.read(path.join(ORIG, 'hubmap', arq + '.glb')), r = {};
  for (const n of doc.getRoot().listNodes()) {
    const me = n.getMesh(); if (!me) continue;
    const M = n.getWorldMatrix(), ms = me.listPrimitives().map(pr => {
      const a = pr.getAttribute('POSITION').getArray(), p = new Float32Array(a.length);
      for (let k = 0; k < a.length; k += 3) for (let j = 0; j < 3; j++) p[k + j] = M[j] * a[k] + M[4 + j] * a[k + 1] + M[8 + j] * a[k + 2] + M[12 + j];
      return { p, i: Uint32Array.from(pr.getIndices().getArray()) };
    });
    r[n.getName().replace(/^VH_[MF]_/, '')] = soldar(juntar(ms.map(m => ({ ...m, p: m.p.map(v => v * 10) }))));
  }
  return (cacheGlb[arq] = r);
}

/* ---------- operações de malha ---------- */
function juntar(ms) {
  let nv = 0, ni = 0; for (const m of ms) { nv += m.p.length; ni += m.i.length; }
  const p = new Float32Array(nv), i = new Uint32Array(ni); let a = 0, b = 0;
  for (const m of ms) { p.set(m.p, a); for (let k = 0; k < m.i.length; k++) i[b + k] = m.i[k] + a / 3; a += m.p.length; b += m.i.length; }
  return { p, i };
}
const caixa = m => { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let k = 0; k < m.p.length; k++) { const j = k % 3; a[j] = Math.min(a[j], m.p[k]); b[j] = Math.max(b[j], m.p[k]); } return { min: a, max: b, c: a.map((v, j) => (v + b[j]) / 2), t: a.map((v, j) => b[j] - v) }; };
const mapear = (m, f) => { const p = new Float32Array(m.p.length); for (let k = 0; k < p.length; k += 3) p.set(f(m.p[k], m.p[k + 1], m.p[k + 2]), k); return { p, i: m.i }; };
function vizinhos(m) {
  const n = m.p.length / 3, v = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < m.i.length; t += 3) { const [a, b, c] = [m.i[t], m.i[t + 1], m.i[t + 2]]; v[a].add(b).add(c); v[b].add(a).add(c); v[c].add(a).add(b); }
  return v.map(s => [...s]);
}
function suavizar(m, vezes, forca = .5) { // Taubin: alisa sem encolher
  const viz = vizinhos(m); let p = Float64Array.from(m.p);
  for (let r = 0; r < vezes * 2; r++) {
    const f = r % 2 ? -forca * 1.04 : forca, q = p.slice();
    for (let v = 0; v < viz.length; v++) { const n = viz[v]; if (!n.length) continue; for (let j = 0; j < 3; j++) { let s = 0; for (const u of n) s += p[u * 3 + j]; q[v * 3 + j] += f * (s / n.length - p[v * 3 + j]); } }
    p = q;
  }
  return { p: Float32Array.from(p), i: m.i };
}
function subdividir(m) { // Loop
  const n = m.p.length / 3, A = new Map(), P = [...m.p], I = [];
  const ar = (a, b, c) => { const k = a < b ? a * n + b : b * n + a; let e = A.get(k); if (!e) { e = { a, b, o: [], id: P.length / 3 }; A.set(k, e); P.push(0, 0, 0); } e.o.push(c); return e.id; };
  for (let t = 0; t < m.i.length; t += 3) { const [a, b, c] = [m.i[t], m.i[t + 1], m.i[t + 2]], x = ar(a, b, c), y = ar(b, c, a), z = ar(c, a, b); I.push(a, x, z, x, b, y, z, y, c, x, y, z); }
  for (const e of A.values()) for (let j = 0; j < 3; j++) P[e.id * 3 + j] = e.o.length === 2 ? .375 * (m.p[e.a * 3 + j] + m.p[e.b * 3 + j]) + .125 * (m.p[e.o[0] * 3 + j] + m.p[e.o[1] * 3 + j]) : .5 * (m.p[e.a * 3 + j] + m.p[e.b * 3 + j]);
  const viz = vizinhos(m), borda = new Set(); for (const e of A.values()) if (e.o.length !== 2) borda.add(e.a).add(e.b);
  for (let v = 0; v < n; v++) { const k = viz[v].length; if (!k || borda.has(v)) continue; const be = k === 3 ? 3 / 16 : 3 / (8 * k); for (let j = 0; j < 3; j++) { let s = 0; for (const u of viz[v]) s += m.p[u * 3 + j]; P[v * 3 + j] = (1 - k * be) * m.p[v * 3 + j] + be * s; } }
  return { p: Float32Array.from(P), i: Uint32Array.from(I) };
}
function simplificar(m, tris, erro = .02) {
  if (m.i.length / 3 <= tris) return m;
  const [i] = MeshoptSimplifier.simplify(m.i, m.p, 3, Math.floor(tris) * 3, erro, []);
  return compactar({ p: m.p, i });
}
function compactar(m) { const R = new Map(), P = [], I = new Uint32Array(m.i.length); for (let k = 0; k < I.length; k++) { let r = R.get(m.i[k]); if (r === undefined) { r = P.length / 3; R.set(m.i[k], r); P.push(m.p[m.i[k] * 3], m.p[m.i[k] * 3 + 1], m.p[m.i[k] * 3 + 2]); } I[k] = r; } return { p: Float32Array.from(P), i: I }; }

/* tubo ao longo de pontos, raio variável */
function tubo(pts, raio, lados = 14) {
  const P = [], I = []; let nx = [1, 0, 0];
  const sub = (a, b) => a.map((v, j) => v - b[j]), nor = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  pts.forEach((c, k) => {
    const t = nor(sub(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(k - 1, 0)])); const by = nor(cr(t, nx)); nx = nor(cr(by, t));
    const [ra, rb] = [].concat(raio(k / (pts.length - 1)));
    for (let s = 0; s < lados; s++) { const w = s / lados * Math.PI * 2; for (let j = 0; j < 3; j++) P.push(c[j] + nx[j] * Math.cos(w) * ra + by[j] * Math.sin(w) * (rb ?? ra)); }
    if (k) for (let s = 0; s < lados; s++) { const a = (k - 1) * lados + s, b = (k - 1) * lados + (s + 1) % lados; I.push(a, b, a + lados, b, b + lados, a + lados); }
  });
  return { p: Float32Array.from(P), i: Uint32Array.from(I) };
}
/* superfície de um campo implícito (surface nets) */
function superficie(f, min, max, h) {
  const n = min.map((v, j) => Math.ceil((max[j] - v) / h) + 1), id = (x, y, z) => x + n[0] * (y + n[1] * z), S = new Float32Array(n[0] * n[1] * n[2]);
  for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) S[id(x, y, z)] = f(min[0] + x * h, min[1] + y * h, min[2] + z * h);
  const C = new Map(), P = [], I = [], o = [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]], E = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) {
    const s = o.map(q => S[id(x + q[0], y + q[1], z + q[2])]); let c = [0, 0, 0], k = 0;
    for (const [a, b] of E) if (s[a] < 0 !== s[b] < 0) { const t = s[a] / (s[a] - s[b]); for (let j = 0; j < 3; j++) c[j] += o[a][j] + t * (o[b][j] - o[a][j]); k++; }
    if (k) { C.set(id(x, y, z), P.length / 3); P.push(min[0] + (x + c[0] / k) * h, min[1] + (y + c[1] / k) * h, min[2] + (z + c[2] / k) * h); }
  }
  const D = [1, n[0], n[0] * n[1]];
  for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) {
    const a = id(x, y, z);
    for (let e = 0; e < 3; e++) { const b = a + D[e]; if (S[a] < 0 === S[b] < 0) continue; const u = D[(e + 1) % 3], v = D[(e + 2) % 3], q = [a, a - u, a - u - v, a - v].map(k => C.get(k)); if (q.some(k => k === undefined)) continue; S[a] < 0 ? I.push(q[0], q[1], q[2], q[0], q[2], q[3]) : I.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
  }
  return { p: Float32Array.from(P), i: Uint32Array.from(I) };
}

/* ---------- seleção ---------- */
const ids = (...ns) => { const s = new Set(); for (const n of ns.flat()) { if (/^FJ/.test(n)) s.add(n); else if (conceito[n.toLowerCase()]) for (const e of conceito[n.toLowerCase()]) s.add(e); else throw new Error('conceito inexistente: ' + n); } return [...s]; };
const bp = (...ns) => juntar(ids(...ns).map(lerObj));
const porNome = re => Object.keys(nome).filter(i => re.test(nome[i]));

const pacotes = {};            // pacote -> [{org, parte, malha}]
const ancoras = {};            // org -> {rotulo: [x,y,z]}
function por(pac, org, parte, m, tris, { sub = 0, lisa = 0, erro } = {}) {
  if (lisa) m = suavizar(m, lisa);
  for (let k = 0; k < sub; k++) m = subdividir(m);
  if (tris) m = simplificar(m, tris, erro);
  (pacotes[pac] ??= []).push({ org, parte, m });
}
/* ponto da superfície mais distante do eixo do corpo perto do centro da peça */
function ancorar(org, rot, m, para = [0, 0, 1]) { const c = caixa(m).c; let best = -1e9, q; for (let k = 0; k < m.p.length; k += 3) { const d = [0, 1, 2].map(j => m.p[k + j] - c[j]), s = d[0] * para[0] + d[1] * para[1] + d[2] * para[2] - 2.2 * Math.hypot(...d) * .5; if (s > best) { best = s; q = [...m.p.slice(k, k + 3)]; } } (ancoras[org] ??= {})[rot] = q.map(v => +v.toFixed(4)); }

/* ---------- CORAÇÃO ---------- */
const med = X => [0, 1, 2].map(j => X.reduce((s, x) => s + x[j], 0) / X.length);
{
  // a parede dos ventrículos é uma peça só: separa direita/esquerda pela cavidade mais próxima
  const V = bp('wall of ventricle'), cE = bp('cavity of left ventricle'), cD = bp('cavity of right ventricle');
  const dist = (m, x, y, z) => { let b = 1e9; for (let k = 0; k < m.p.length; k += 3) b = Math.min(b, (m.p[k] - x) ** 2 + (m.p[k + 1] - y) ** 2 + (m.p[k + 2] - z) ** 2); return Math.sqrt(b); };
  const g = Float32Array.from({ length: V.p.length / 3 }, (_, v) => dist(cE, V.p[v * 3], V.p[v * 3 + 1], V.p[v * 3 + 2]) - .06 - dist(cD, V.p[v * 3], V.p[v * 3 + 1], V.p[v * 3 + 2]));
  const E = [], D = []; for (let t = 0; t < V.i.length; t += 3) (g[V.i[t]] + g[V.i[t + 1]] + g[V.i[t + 2]] < 0 ? E : D).push(V.i[t], V.i[t + 1], V.i[t + 2]);
  por('corpo', 'coracao', 'ventriculo-esquerdo', compactar({ p: V.p, i: Uint32Array.from(E) }), 14000, { erro: .004 });
  por('corpo', 'coracao', 'ventriculo-direito', compactar({ p: V.p, i: Uint32Array.from(D) }), 13000, { erro: .004 });
}
por('corpo', 'coracao', 'atrio-direito', bp('wall of right atrium'), 12000);
por('corpo', 'coracao', 'atrio-esquerdo', bp('wall of left atrium'), 0);
por('corpo', 'coracao', 'valvas', juntar(porNome(/(cusp|leaflet) of (pulmonary|aortic|mitral|tricuspid) valve$/i).map(lerObj)), 14000);
por('corpo', 'coracao', 'musculos-papilares', juntar(porNome(/papillary muscle of/i).map(lerObj)), 0);
const vc = ids('heart').map(i => [i, nome[i]]);
por('corpo', 'coracao', 'coronarias', juntar(vc.filter(([, n]) => /coronary artery|conus artery/i.test(n)).map(([i]) => lerObj(i))), 14000);
por('corpo', 'coracao', 'veias-cardiacas', juntar(vc.filter(([, n]) => /vein|coronary sinus/i.test(n)).map(([i]) => lerObj(i))), 5000);

por('corpo', 'coracao', 'aorta', bp('ascending aorta', 'arch of aorta'), 0, { sub: 1, lisa: 2 });
por('corpo', 'coracao', 'tronco-pulmonar', bp('pulmonary trunk'), 0, { sub: 1 });

/* ---------- VASOS ---------- */
const fora = /penis|coronary|interventricular|ventricular|conus|cardiac|marginal (branch|vein)|diagonal|circumflex branch|segment|testicular|scrot|ciliary|retin/i;
const filtra = l => l.filter(i => arquivo[i] && !fora.test(nome[i]));
const pulA = ids('pulmonary artery', 'pulmonary trunk'), pulV = ids('pulmonary vein');
const grandesA = ids('aorta'), grandesV = ids('superior vena cava', 'inferior vena cava');
const art = filtra(ids('systemic artery', 'artery')).filter(i => !pulA.includes(i) && !grandesA.includes(i)), vei = filtra(ids('vein')).filter(i => !pulV.includes(i) && !pulA.includes(i) && !grandesV.includes(i) && !art.includes(i));
por('corpo', 'vasos', 'aorta', bp(...grandesA), 9000, { lisa: 2 });
por('corpo', 'vasos', 'veias-cavas', bp(...grandesV), 4000, { lisa: 2 });
por('corpo', 'vasos', 'arterias', juntar(art.map(lerObj)), 95000);
por('corpo', 'vasos', 'veias', juntar(vei.map(lerObj)), 85000);
por('corpo', 'vasos', 'arterias-pulmonares', juntar(pulA.filter(i => arquivo[i]).map(lerObj)), 14000);
por('corpo', 'vasos', 'veias-pulmonares', juntar(pulV.filter(i => arquivo[i]).map(lerObj)), 12000);

/* ---------- RESPIRATÓRIO ---------- */
const L = await glb('VH_M_Lung');
const seg = re => Object.keys(L).filter(k => /bronchopulmonary_segment/.test(k) && re.test(k));
const lobos = {
  'lobo-superior-direito': seg(/^right_(apical|posterior|anterior)_bron/), 'lobo-medio-direito': seg(/^right_(lateral|medial)_bron/), 'lobo-inferior-direito': seg(/^right_(superior|.*basal)_bron/),
  'lobo-superior-esquerdo': seg(/^left_(apical|posterior|anterior|lingula.*)_bron/), 'lobo-inferior-esquerdo': seg(/^left_(superior|.*basal)_bron/),
};
const bron = re => porNome(re).filter(i => /bronch/i.test(nome[i]) && !/arter|vein|branch/i.test(nome[i]));
const lado = { direito: caixa(juntar(porNome(/^(right .*|(lateral|medial) segmental )bronch.* tree|right.*segmental bronchial tree/i).map(lerObj))), esquerdo: caixa(juntar(porNome(/^(left .*|.*lingular )bronchial tree/i).map(lerObj))) };
for (const d of ['direito', 'esquerdo']) {
  const nomes = Object.keys(lobos).filter(k => k.endsWith(d)), tudo = caixa(juntar(nomes.flatMap(n => lobos[n]).map(k => L[k]))), a = lado[d];
  console.log('pulmão', d, 'brônquios', a.min.map(v => v.toFixed(2)), a.max.map(v => v.toFixed(2)), 'modelo', tudo.t.map(v => v.toFixed(2)));
  // o pulmão envolve os brônquios com ~1 cm de folga
  const f = .11, min = a.min.map((v, j) => v - f * (j === 0 && d === 'esquerdo' ? .2 : 1)), max = a.max.map((v, j) => v + f * (j === 0 && d === 'direito' ? .2 : 1));
  for (const n of nomes) por('corpo', 'pulmoes', n, mapear(juntar(lobos[n].map(k => L[k])), (...v) => v.map((c, j) => min[j] + (c - tudo.min[j]) / tudo.t[j] * (max[j] - min[j]))), 0, { sub: 1 });
}
por('corpo', 'pulmoes', 'bronquios', juntar(bron(/bronch/i).map(lerObj)), 26000);
por('corpo', 'traqueia', 'traqueia', bp('trachea'), 0);
por('corpo', 'laringe', 'cartilagem-tireoidea', bp('thyroid cartilage'), 0, { sub: 1 });
por('corpo', 'laringe', 'cartilagem-cricoidea', bp('FJ2440'), 0, { sub: 1 });
por('corpo', 'laringe', 'epiglote', bp('epiglottis'), 3000);
por('corpo', 'laringe', 'aritenoides', juntar(porNome(/arytenoid cartilage|corniculate|cuneiform cart/i).map(lerObj)), 0, { sub: 1 });
por('corpo', 'diafragma', 'diafragma', bp('diaphragm'), 16000);

/* ---------- DIGESTÓRIO ---------- */
por('corpo', 'lingua', 'lingua', bp('tongue'), 0, { sub: 2 });
por('corpo', 'esofago', 'esofago', bp('esophagus'), 0, { sub: 2 });
por('corpo', 'estomago', 'estomago', bp('stomach'), 0, { sub: 2, lisa: 1 });
const segF = r => porNome(new RegExp(`^Hepatovenous segment (${r})$`));
por('corpo', 'figado', 'lobo-direito', juntar(segF('V|VI|VII|VIII').map(lerObj)), 14000);
por('corpo', 'figado', 'lobo-esquerdo', juntar(segF('II|III|IV').map(lerObj)), 11000);
por('corpo', 'figado', 'lobo-caudado', bp('caudate lobe of liver'), 3000);
por('corpo', 'vesicula', 'vesicula', bp('gallbladder'), 0, { sub: 1 });
por('corpo', 'vesicula', 'ductos-biliares', juntar(porNome(/^(common hepatic|cystic|left hepatic|right hepatic|common bile) duct$/i).map(lerObj)), 0);
por('corpo', 'pancreas', 'pancreas', bp('parenchyma of pancreas'), 0, { sub: 1 });
por('corpo', 'pancreas', 'ducto-pancreatico', bp('pancreatic duct'), 2500);
por('corpo', 'intestino-delgado', 'duodeno', bp('duodenum'), 0, { sub: 1 });
por('corpo', 'intestino-delgado', 'jejuno', bp('jejunum'), 0, { sub: 1 });
por('corpo', 'intestino-delgado', 'ileo', bp('ileum'), 0, { sub: 1 });
por('corpo', 'intestino-grosso', 'colo-ascendente', bp('ascending colon', 'cecum'), 0, { sub: 1 });
por('corpo', 'intestino-grosso', 'colo-transverso', bp('transverse colon'), 0, { sub: 1 });
por('corpo', 'intestino-grosso', 'colo-descendente', bp('descending colon'), 0, { sub: 1 });
por('corpo', 'intestino-grosso', 'reto', bp('rectum'), 0, { sub: 1 });
por('corpo', 'intestino-grosso', 'apendice', bp('appendix'), 0, { sub: 1 });
por('corpo', 'intestino-grosso', 'tenias', bp('FJ2568', 'FJ2569', 'FJ2570'), 12000);

/* ---------- URINÁRIO / LINFÁTICO / ENDÓCRINO ---------- */
por('corpo', 'rins', 'rim-direito', bp('right kidney'), 0, { sub: 1 });
por('corpo', 'rins', 'rim-esquerdo', bp('left kidney'), 0, { sub: 1 });
por('corpo', 'ureteres', 'ureteres', bp('right ureter', 'left ureter'), 0);
por('corpo', 'bexiga', 'bexiga', bp('urinary bladder'), 0, { sub: 3 });
por('corpo', 'uretra', 'uretra', bp('urethra'), 0, { sub: 1 });
por('corpo', 'baco', 'baco', bp('spleen'), 0, { sub: 2 });
por('corpo', 'timo', 'timo', bp('thymus'), 0, { sub: 1 });
por('corpo', 'hipofise', 'hipofise', bp('pituitary gland'), 0, { sub: 1 });
por('corpo', 'suprarrenais', 'suprarrenais', bp('right adrenal gland', 'left adrenal gland'), 0);
// Tireoide (modelagem própria): dois lobos e istmo abraçando a traqueia
{
  const tr = bp('trachea'), alt = caixa(bp('FJ2440')).min[1] - .06, fat = []; for (let k = 0; k < tr.p.length; k += 3) if (Math.abs(tr.p[k + 1] - alt) < .08) fat.push([...tr.p.slice(k, k + 3)]);
  const c = med(fat), r = Math.max(...fat.map(v => Math.hypot(v[0] - c[0], v[2] - c[2])));
  const eli = (p, o, s) => { const d = Math.hypot(...p.map((v, j) => (v - o[j]) / s[j])); return (d - 1) * Math.min(...s); }, uni = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
  const f = (px, py, pz) => {
    const ax = Math.abs(px - c[0]), t = (py - alt) / .26, lobo = eli([ax, py, pz], [r + .055 - .03 * t, alt + .03, c[2] + .02 - .05 * t], [.085 - .028 * t, .27, .105 - .03 * t]);
    const ist = Math.max(Math.abs(Math.hypot(px - c[0], pz - c[2]) - (r + .035)) - .03, Math.abs(py - alt + .08) - .06, c[2] + .03 - pz);
    return Math.max(uni(lobo, ist, .06), r + .004 - Math.hypot(px - c[0], pz - c[2])) + .004 * Math.sin(px * 60) * Math.sin(py * 55) * Math.sin(pz * 58);
  };
  por('corpo', 'tireoide', 'tireoide', superficie(f, [c[0] - .5, alt - .45, c[2] - .4], [c[0] + .5, alt + .5, c[2] + .5], .016), 9000, { lisa: 2 });
}

/* ---------- NERVOSO ---------- */
const ld = (...n) => n.flatMap(k => ['Left ' + k, 'Right ' + k]).flatMap(k => porNome(new RegExp('^' + k + '$', 'i')));
const cer = (parte, l, t) => { if (!l.length) throw new Error('vazio ' + parte); por('corpo', 'encefalo', parte, juntar(l.map(lerObj)), t); };
cer('lobo-frontal', ld('superior frontal gyrus', 'middle frontal gyrus', 'inferior frontal gyrus', 'precentral gyrus'), 22000);
cer('lobo-parietal', ld('postcentral gyrus', 'superior parietal lobule', 'supramarginal gyrus', 'angular gyrus'), 19000);
cer('lobo-temporal', ld('middle temporal gyrus', 'inferior temporal gyrus', 'fusiform gyrus', 'parahippocampal gyrus', 'superior temporal gyrus').concat(porNome(/part of (left|right) superior temporal gyrus/i)), 17000);
cer('lobo-occipital', ld('occipital lobe'), 8000);
cer('substancia-branca', ld('white matter of .*').concat(porNome(/^White matter of (left|right) cerebral/i), ld('cingulate gyrus', 'insula')), 22000);
cer('corpo-caloso', porNome(/^corpus callosum$/i), 8000);
cer('cerebelo', ids('cerebellum'), 20000);
cer('tronco-encefalico', porNome(/^(midbrain|pons|medulla oblongata)$/i), 10000);
{ // Medula: tubo pelo canal vertebral, com raízes nervosas (modelagem própria)
  const discos = porNome(/^Intervertebral disk/i).map(i => caixa(lerObj(i))).sort((a, b) => b.c[1] - a.c[1]);
  const topo = caixa(bp('FJ1737')), pts = [[topo.c[0], topo.max[1], topo.c[2]], topo.c, ...discos.map(d => [d.c[0], d.c[1], d.min[2] - .085])];
  const liso = P => { let Q = P; for (let r = 0; r < 3; r++) { const N = [Q[0]]; for (let k = 0; k < Q.length - 1; k++) N.push(Q[k].map((v, j) => .75 * v + .25 * Q[k + 1][j]), Q[k].map((v, j) => .25 * v + .75 * Q[k + 1][j])); N.push(Q.at(-1)); Q = N; } return Q; };
  const nL1 = pts.length - 4, cord = liso(pts.slice(0, nL1));
  const g = (t, c, s) => Math.exp(-(((t - c) / s) ** 2));
  por('corpo', 'medula', 'medula', tubo(cord, t => { const r = (.048 + .016 * g(t, .2, .1) + .014 * g(t, .88, .07)) * Math.min(1, (1.001 - t) / .07); return [r * 1.15, r * .9]; }, 16), 0);
  const raizes = [];
  pts.slice(2, nL1).forEach((p, k) => { for (const s of [-1, 1]) { const q = 6, R = []; for (let j = 0; j <= q; j++) { const t = j / q; R.push([p[0] + s * (.03 + .27 * t), p[1] - (.05 + .012 * k) * t * t, p[2] - .02 + .1 * t]); } raizes.push(tubo(R, t => .013 + .008 * Math.exp(-(((t - .7) / .15) ** 2)), 7)); } });
  por('corpo', 'medula', 'nervos-espinais', juntar(raizes), 0);
  const cauda = [], ini = cord.at(-6), fim = pts.slice(nL1 - 1); for (let k = -4; k <= 4; k++) cauda.push(tubo(liso([ini, ...fim.map((p, j) => [p[0] + k * .012 * (1 + j * .5), p[1], p[2] + (k % 2) * .012]), [k * .05, fim.at(-1)[1] - .35, fim.at(-1)[2] - .12]]), () => .007, 6));
  por('corpo', 'medula', 'cauda-equina', juntar(cauda), 0);
}
const olho = (p, l, t) => por('corpo', 'olhos', p, juntar(l.filter(i => arquivo[i]).map(lerObj)), t);
olho('esclera', ld('sclera'), 9000); olho('cornea', ld('cornea'), 3000); olho('iris', ld('iris'), 6400); olho('cristalino', ld('lens'), 0); olho('humor-vitreo', ld('vitreous body'), 4000); olho('coroide', ld('choroid'), 9000); olho('retina', porNome(/^Optic part of (left|right) retina/i), 9000);
olho('nervo-optico', ld('optic nerve'), 5000); olho('musculos-do-olho', ld('superior rectus', 'inferior rectus', 'lateral rectus', 'medial rectus', 'superior oblique', 'inferior oblique'), 12000);

/* ---------- REPRODUTOR ---------- */
por('corpo', 'testiculos', 'testiculos', bp('testis'), 0, { sub: 2 });
por('corpo', 'testiculos', 'epididimos', bp('epididymis'), 0, { sub: 2 });
por('corpo', 'testiculos', 'ductos-deferentes', bp('deferent duct'), 0, { sub: 1 });
por('corpo', 'prostata', 'prostata', bp('prostate'), 0, { sub: 2 });
por('corpo', 'prostata', 'vesiculas-seminais', bp('seminal vesicle'), 0, { sub: 1 });
{
  const U = await glb('VH_F_Uterus'), t = {}; for (const f of ['VH_F_Fallopian_Tube_L', 'VH_F_Fallopian_Tube_R', 'VH_F_Ovary_L', 'VH_F_Ovary_R', 'VH_F_Vagina']) Object.assign(t, await glb(f));
  const c = caixa(juntar(Object.values(U))).c, fe = l => mapear(juntar(l), (a, b, d) => [a - c[0], b - c[1], d - c[2]]);
  const ut = re => Object.keys(U).filter(k => re.test(k)).map(k => U[k]), tt = re => Object.keys(t).filter(k => re.test(k)).map(k => t[k]);
  por('feminino', 'utero', 'corpo-do-utero', fe(ut(/wall|fundus|body|segment|cornua/)), 16000);
  por('feminino', 'utero', 'colo-do-utero', fe(ut(/cervix/)), 0);
  por('feminino', 'utero', 'canal-vaginal', fe(tt(/vagina/i)), 5000);
  por('feminino', 'ovarios', 'ovarios', fe(tt(/ovary/)), 0, { sub: 2 });
  por('feminino', 'ovarios', 'tubas-uterinas', fe(tt(/isthmus|ampulla|infundib/)), 16000);
  por('feminino', 'ovarios', 'fimbrias', fe(tt(/fibria|fimbria/)), 4000);
}

/* ---------- RIM DETALHADO (HuBMAP) ---------- */
{
  const K = await glb('VH_M_Kidney_L'), k = re => juntar(Object.keys(K).filter(n => re.test(n)).map(n => K[n])), c = caixa(k(/capsule/)).c, ce = m => mapear(m, (a, b, d) => [a - c[0], b - c[1], d - c[2]]);
  por('rim', 'rim', 'capsula', ce(k(/capsule/)), 6000); por('rim', 'rim', 'cortex', ce(k(/outer_cortex/)), 9000); por('rim', 'rim', 'colunas', ce(k(/column/)), 14000);
  por('rim', 'rim', 'piramides', ce(k(/pyramid/)), 16000); por('rim', 'rim', 'papilas', ce(k(/papilla/)), 0); por('rim', 'rim', 'hilo', ce(k(/hilum/)), 0);
}

/* ---------- ESQUELETO, MÚSCULOS E PELE ---------- */
const ossos = [...new Set([...ids('bone organ', 'tooth'), ...porNome(/costal cartilage|sternum|manubrium|xiphoid|nasal cartilage|alar cartilage/i)])].filter(i => arquivo[i] && !/disk/i.test(nome[i]));
const cranio = ossos.filter(i => caixa(lerObj(i)).min[1] > 6.2), resto = ossos.filter(i => !cranio.includes(i));
por('esqueleto', 'esqueleto', 'cranio', juntar(cranio.map(lerObj)), 34000); por('esqueleto', 'esqueleto', 'ossos', juntar(resto.map(lerObj)), 95000);
por('esqueleto', 'esqueleto', 'discos', juntar(porNome(/^Intervertebral disk/i).map(lerObj)), 9000);
const naoMusc = /diaphragm|rectus$|oblique$|palpebrae|pharyn|palat|uvul|laryng|cricothyr|cricoaryt|arytenoid|thyroaryt|vocal/i;
const musc = [...new Set([...ids('muscle organ'), ...porNome(/deltoid$|trapezius$|biceps (brachii|femoris)$|triceps brachii$|gastrocnemius$|rectus femoris$|vastus |calcaneal tendon|pectoralis major$|(flexor (carpi|pollicis|hallucis)|pronator teres|adductor (hallucis|pollicis))|iliotibial/i).filter(i => !/arter|vein|branch/i.test(nome[i]))])].filter(i => arquivo[i] && !(naoMusc.test(nome[i]) && caixa(lerObj(i)).min[1] > 5) && !/diaphragm|cremaster|bulbospong|ischiocav/i.test(nome[i]));
por('musculos', 'musculos', 'musculos', juntar(musc.map(lerObj)), 170000, { erro: .01 });
{ // Pele: silhueta neutra. A região pélvica vira uma membrana lisa (Laplace com borda fixa).
  let m = bp('skin'); const viz = vizinhos(m), n = m.p.length / 3, p = Float64Array.from(m.p);
  const reg = []; for (let v = 0; v < n; v++) { const [a, b, c] = [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]]; if (Math.abs(a) < .66 && b > -1.6 && b < .95 && c > (b < -.55 ? -.45 : .02)) reg.push(v); }
  console.log('pele: vértices neutralizados', reg.length, 'triângulos', m.i.length / 3);
  for (let r = 0; r < 6000; r++) for (const v of reg) { const u = viz[v]; for (let j = 0; j < 3; j++) { let s = 0; for (const k of u) s += p[k * 3 + j]; p[v * 3 + j] += 1.0 * (s / u.length - p[v * 3 + j]); } }
  m = { p: Float32Array.from(p), i: m.i };
  por('corpo', 'pele', 'pele', m, 60000, { erro: .006 });
  por('corpo', 'pele', 'labios-sobrancelhas', juntar([...porNome(/^(Lip|Eyebrow)$/)].map(lerObj)), 5000);
  por('corpo', 'pele', 'cabelo', bp('hair of head'), 14000);
}
const anc = (org, l) => { for (const [r, c, d] of l) { const e = porNome(new RegExp(`^(${c})$`, 'i')); if (!e.length) { console.log('  ! âncora sem peça:', r, c); continue; } ancorar(org, r, juntar(e.map(lerObj)), d); } };
anc('musculos', [['deltoide', 'Acromial part of left deltoid', [1, 0, .3]], ['peitoral', 'Sternocostal part of left pectoralis major'], ['biceps', '(Short|Long) head of right biceps brachii'], ['triceps', 'Long head of left triceps brachii', [0, 0, -1]], ['trapezio', 'Transverse part of left trapezius', [0, 0, -1]], ['gluteo', 'Right gluteus maximus', [0, 0, -1]], ['quadriceps', 'Left rectus femoris'], ['gastrocnemio', '(Medial|Lateral) head of right gastrocnemius', [0, 0, -1]], ['tibial', 'Right tibialis anterior']]);
anc('esqueleto', [['frontal', 'frontal bone'], ['mandibula', 'mandible|.*mandible'], ['clavicula', 'left clavicle'], ['escapula', 'right scapula', [0, 0, -1]], ['esterno', 'body of sternum'], ['costelas', 'right sixth rib|sixth rib'], ['umero', 'left humerus'], ['radio-ulna', 'left radius'], ['coluna', 'third lumbar vertebra'], ['quadril', 'right hip bone'], ['femur', 'left femur'], ['patela', 'right patella'], ['tibia', 'left tibia']]);

/* ---------- OLHO ISOLADO (tela de detalhe) ---------- */
{
  const um = (p, re, t) => por('olho', 'olho', p, juntar(porNome(re).map(lerObj)), t);
  um('esclera', /^Left sclera$/i, 9000); um('cornea', /^Left cornea$/i, 3000); um('iris', /^Left iris$/i, 0); um('cristalino', /^Left lens$/i, 0); um('humor-vitreo', /^Left vitreous body$/i, 4000);
  um('coroide', /^Left choroid$/i, 9000); um('retina', /^Optic part of left retina$/i, 9000); um('nervo-optico', /^Left optic nerve$/i, 4000);
  um('musculos-do-olho', /^Left (superior|inferior|lateral|medial) (rectus|oblique)$/i, 14000);
}
/* ---------- ROTAS DAS VIAGENS: linha central dos tubos ---------- */
const rotas = {};
function linha(id, nomes, n, [de, ate] = []) {
  const m = juntar(ids(...nomes).map(lerObj)), b = caixa(m), y1 = de ?? b.max[1], y0 = ate ?? b.min[1], r = [];
  for (let k = 0; k <= n; k++) { const y = y1 + (y0 - y1) * k / n, h = Math.abs(y1 - y0) / n * .6, s = [0, 0, 0]; let q = 0; for (let v = 0; v < m.p.length; v += 3) if (Math.abs(m.p[v + 1] - y) < h) { s[0] += m.p[v]; s[1] += m.p[v + 1]; s[2] += m.p[v + 2]; q++; } if (q) r.push(s.map(v => +(v / q).toFixed(3))); }
  rotas[id] = r;
}
const pe = l => ['external iliac', 'femoral', 'popliteal', 'posterior tibial'].map(k => `${l} ${k}`);
for (const [l, k] of [['left', 'e'], ['right', 'd']]) {
  linha('arteriaPerna-' + k, pe(l).map(n => n + ' artery'), 16); linha('veiaPerna-' + k, pe(l).map(n => n + ' vein'), 16);
  linha('arteriaPescoco-' + k, [`${l} common carotid artery`, `${l} internal carotid artery`], 8); linha('veiaPescoco-' + k, [`${l} internal jugular vein`], 8);
  linha('ureter-' + k, [`${l} ureter`], 12);
}
linha('aortaDesc', ['descending thoracic aorta'], 6); linha('aortaAbd', ['abdominal aorta'], 5); linha('cavaInf', ['inferior vena cava'], 7); linha('cavaSup', ['superior vena cava'], 3); linha('traqueia', ['trachea'], 6); linha('uretra', ['urethra'], 5);
const centro = (...n) => caixa(bp(...n)).c.map(v => +v.toFixed(3));
Object.assign(rotas, { atrioD: centro('cavity of right atrium'), ventriculoD: centro('cavity of right ventricle'), atrioE: centro('cavity of left atrium'), ventriculoE: centro('cavity of left ventricle'), valvaAo: centro('aortic valve'), valvaPu: centro('pulmonary valve'), valvaMi: centro('mitral valve'), valvaTr: centro('tricuspid valve'), arco: centro('arch of aorta'), aortaAsc: centro('ascending aorta'), tronco: centro('pulmonary trunk'), bronquioE: centro('FJ2450'), bronquioD: centro('FJ2539') });

/* ---------- gravação ---------- */
const man = { ancoras, rotas, pacotes: {} }; let total = 0;
for (const [pac, l] of Object.entries(pacotes)) {
  const bufs = []; let off = 0, tt = 0; const itens = [];
  for (const { org, parte, m: m0 } of l) {
    const m = compactar(m0), [re, uni] = MeshoptEncoder.reorderMesh(m.i, true, true), nv = uni, P = new Float32Array(nv * 3); m.p.length;
    for (let v = 0; v < re.length; v++) if (re[v] < nv) P.set(m.p.subarray(v * 3, v * 3 + 3), re[v] * 3);
    const b = caixa({ p: P }), e = Math.max(...b.t) || 1, Q = new Uint16Array(nv * 4); for (let v = 0; v < nv; v++) for (let j = 0; j < 3; j++) Q[v * 4 + j] = Math.round((P[v * 3 + j] - b.min[j]) / e * 65535);
    const vb = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(Q.buffer), nv, 8), ib = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(m.i.buffer), m.i.length, 4);
    itens.push({ org, parte, nv, ni: m.i.length, vo: off, vl: vb.length, io: off + vb.length, il: ib.length, min: b.min.map(v => +v.toFixed(5)), e: +e.toFixed(6) });
    bufs.push(vb, ib); off += vb.length + ib.length; tt += m.i.length / 3;
    if (process.argv.includes('-v')) console.log('  ', pac, org, parte, m.i.length / 3, b.min.map(v => v.toFixed(2)).join(','), b.max.map(v => v.toFixed(2)).join(','));
  }
  const gz = zlib.gzipSync(Buffer.concat(bufs), { level: 9 }); fs.writeFileSync(path.join(SAIDA, pac + '.bin.gz'), gz); man.pacotes[pac] = itens; total += gz.length;
  console.log(pac, itens.length, 'partes', Math.round(tt / 1000) + 'k triângulos', (gz.length / 1e6).toFixed(2) + ' MB');
}
fs.writeFileSync(path.join(SAIDA, 'manifesto.json'), JSON.stringify(man));
console.log('total', (total / 1e6).toFixed(2), 'MB');
