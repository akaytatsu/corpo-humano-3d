// Etiquetas no estilo prancha de anatomia: duas colunas com linhas até o ponto 3D.
import * as THREE from 'three';
import { projetar, aCadaQuadro, tamanho, desl, camera } from './cena.js';
const caixa = document.getElementById('rotulos'), svg = document.getElementById('linhas'); let itens = [];
export function rotular(lista, raio3d = null, centro3d = null) {
  caixa.replaceChildren(); svg.replaceChildren();
  itens = lista.map((l, k) => {
    const b = document.createElement(l.clique ? 'button' : 'span'); b.className = 'rotulo'; b.textContent = l.nome; if (l.clique) { b.type = 'button'; b.onclick = l.clique; } caixa.append(b);
    const li = document.createElementNS('http://www.w3.org/2000/svg', 'path'), c = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); c.setAttribute('r', 5); svg.append(li, c);
    if (l.dentro) li.classList.add('dentro');
    return { ...l, b, li, c, y: null, lado: null, raio3d, centro3d, k };
  });
  document.body.classList.toggle('com-rotulos', !!itens.length);
}
export function marcar(k) { itens.forEach((i, j) => { const on = j === k; i.b.classList.toggle('ativo', on); i.li.classList.toggle('ativo', on); i.c.classList.toggle('ativo', on); if (i.clique) i.b.setAttribute('aria-pressed', on); }); }
export const contar = () => itens.length;
const o = new THREE.Vector3();
function virar(i) { if (!i.nrm) return; i.pos(o); const at = i.nrm.dot(o.subVectors(camera.position, o)) < 0; if (at !== i.atras) { i.atras = at; for (const e of [i.b, i.li, i.c]) e.classList.toggle('atras', at); i.b.title = at ? 'Fica do outro lado. Clique para girar.' : ''; } }
const v = new THREE.Vector3(), q = new THREE.Vector3();
aCadaQuadro(dt => {
  if (!itens.length) return; const { W, H } = tamanho(), cx = W / 2 - desl.x, livre = W - 2 * Math.abs(desl.x);
  let R = 200; if (itens[0].centro3d) { const a = projetar(itens[0].centro3d); let r = 0; for (const i of itens) { i.p = projetar(i.pos(v)); virar(i); r = Math.max(r, Math.abs(i.p.x - a.x)); } R = r; } else for (const i of itens) i.p = projetar(i.pos(v));
  const meia = livre / 2, col = Math.min(meia - 235, Math.max(130, R + 70)), ini = cx - meia, larg = Math.max(150, meia - Math.max(130, col) - 24);
  for (const i of itens) { const d = i.p.x - cx; if (!i.lado || Math.abs(d) > 26) i.lado = d < 0 ? -1 : 1; }
  const n = [-1, 1].map(s => itens.filter(i => i.lado === s)); // equilibra as colunas
  for (const [a, b] of [[0, 1], [1, 0]]) while (n[a].length > n[b].length + 1) { n[a].sort((x, y) => Math.abs(x.p.x - cx) - Math.abs(y.p.x - cx)); const m = n[a].shift(); m.lado = a ? -1 : 1; n[b].push(m); }
  for (const g of n) {
    g.sort((a, b) => a.p.y - b.p.y); const alt = Math.min(62, (H - 250) / Math.max(1, g.length)); let y = 105; const ys = g.map(i => (y = Math.max(y, i.p.y - alt / 2) + 0, y += alt, y - alt)); let lim = H - 150; for (let k = g.length - 1; k >= 0; k--) { ys[k] = Math.min(ys[k], lim - alt); lim = ys[k]; }
    g.forEach((i, k) => {
      i.y = i.y === null ? ys[k] : i.y + (ys[k] - i.y) * Math.min(1, dt * 8); const x = cx + i.lado * col;
      i.b.style.maxWidth = larg + 'px'; i.b.style.transform = `translate(${x}px,${i.y}px) translate(${i.lado < 0 ? '-100%' : '0'},-50%)`; i.b.dataset.lado = i.lado;
      const fx = x + i.lado * 2, qx = x - i.lado * 26; i.li.setAttribute('d', `M${fx} ${i.y}L${qx} ${i.y}L${i.p.x} ${i.p.y}`); i.c.setAttribute('cx', i.p.x); i.c.setAttribute('cy', i.p.y);
    });
  }
  void ini; void q;
});
