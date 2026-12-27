// Cena, câmera, luzes, voo de câmera e seleção por clique (leitura de cor na GPU).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { comuns } from './materiais.js';

export const tela = document.getElementById('tela');
export const cena = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(30, 1, .03, 400);
export let renderer, controles;
export const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
const quadro = []; export const aCadaQuadro = f => quadro.push(f);
export const desl = { x: 0, y: 0, ax: 0, ay: 0 };   // deslocamento do centro quando há painel
let W = 1, H = 1, razao = Math.min(devicePixelRatio || 1, 1.75);
export const qualidade = { leve: false };

export function iniciarCena() {
  renderer = new THREE.WebGLRenderer({ canvas: tela, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.localClippingEnabled = true;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = .95;
  const pm = new THREE.PMREMGenerator(renderer);
  cena.environment = pm.fromScene(new RoomEnvironment(), .03).texture; cena.environmentIntensity = .4;
  const luz = (c, i, x, y, z) => { const l = new THREE.DirectionalLight(c, i); l.position.set(x, y, z); camera.add(l, l.target); l.target.position.set(0, 0, -10); return l; };
  luz('#fff0e0', 1.9, -7, 8, 6); luz('#9fd4ff', 1.5, 10, 3, -22); luz('#ffd2b8', .7, 8, -4, 4);
  cena.add(camera);
  controles = new OrbitControls(camera, tela);
  Object.assign(controles, { enableDamping: true, dampingFactor: .07, minDistance: .25, maxDistance: 60, zoomSpeed: .8, rotateSpeed: .75, panSpeed: .6 });
  controles.addEventListener('start', () => { voo = raioAlvo = null; controles.autoRotate = false; });
  camera.position.set(0, 1, 38); controles.target.set(0, 0, 0);
  addEventListener('resize', medir); medir();
  renderer.setAnimationLoop(rodar);
}
function medir() { W = innerWidth; H = innerHeight; renderer.setPixelRatio(razao); renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); }
export const tamanho = () => ({ W, H });

/* ---- voo ---- */
let voo = null, raioAlvo = null; export const recuar = r => { raioAlvo = r; };
const esf = new THREE.Spherical(), v3 = new THREE.Vector3();
export function voar({ alvo, dist, az, el, dur = 1.5 }) {
  raioAlvo = null;
  v3.copy(camera.position).sub(controles.target); esf.setFromVector3(v3);
  const de = { t: controles.target.clone(), r: esf.radius, az: esf.theta, el: Math.PI / 2 - esf.phi };
  let daz = (az ?? de.az) - de.az; daz = Math.atan2(Math.sin(daz), Math.cos(daz));
  voo = { de, para: { t: new THREE.Vector3(...alvo), r: dist, az: de.az + daz, el: el ?? .06 }, t: 0, dur: calmo ? .01 : dur };
  if (document.hidden) { passoVoo(99); }
}
function passoVoo(dt) {
  if (!voo) return; voo.t = Math.min(1, voo.t + dt / voo.dur);
  const k = voo.t, e = k < .5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2, { de, para } = voo, m = (a, b) => a + (b - a) * e;
  controles.target.lerpVectors(de.t, para.t, e);
  esf.set(m(de.r, para.r), Math.PI / 2 - m(de.el, para.el), m(de.az, para.az)); camera.position.setFromSpherical(esf).add(controles.target);
  if (voo.t >= 1) voo = null;
}
/* distância para a caixa caber na área livre (desconta painéis) */
export function distancia(caixa, folga = 1.18) {
  const t = caixa.getSize(new THREE.Vector3()), livreW = Math.max(.25, 1 - 2 * Math.abs(desl.ax) / W), livreH = Math.max(.3, 1 - 2 * Math.abs(desl.ay) / H), f = Math.tan(camera.fov * Math.PI / 360);
  return Math.max(t.y / 2 / f / livreH, Math.hypot(t.x, t.z * .5) / 2 / f / (W / H) / livreW) * folga + t.z / 2;
}

/* ---- seleção ---- */
const alvoSel = new THREE.WebGLRenderTarget(1, 1), px = new Uint8Array(4), camSel = new THREE.PerspectiveCamera(), cenaSel = new THREE.Scene(), pares = [];
cenaSel.background = new THREE.Color(0);
export function registrarSelecao(malha) {
  const id = pares.length + 1, m = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB((id & 255) / 255, (id >> 8) / 255, 0, THREE.LinearSRGBColorSpace), side: THREE.DoubleSide, toneMapped: false, clippingPlanes: malha.material.clippingPlanes });
  const c = new THREE.Mesh(malha.geometry, m); c.matrixAutoUpdate = false; cenaSel.add(c); pares.push([c, malha]);
}
export function selecionar(x, y, filtro) {
  for (const [c, m] of pares) { c.visible = m.visible && filtro(m); if (c.visible) c.matrix.copy(m.matrixWorld); }
  camSel.copy(camera, false); camSel.setViewOffset(W, H, desl.x + x, desl.y + y, 1, 1); camSel.updateMatrixWorld();
  const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(alvoSel); renderer.render(cenaSel, camSel); renderer.readRenderTargetPixels(alvoSel, 0, 0, 1, 1, px); renderer.setRenderTarget(null); renderer.toneMapping = tm;
  return pares[px[0] + px[1] * 256 - 1]?.[1] ?? null;
}
/* mapa do que se vê na posição final do voo: escolhe pontos visíveis para as etiquetas */
export function mapaVisivel(filtro) {
  const w = 480, h = Math.round(480 * H / W), c = new THREE.PerspectiveCamera(camera.fov, W / H, camera.near, camera.far), f = voo?.para;
  if (f) { esf.set(f.r, Math.PI / 2 - f.el, f.az); c.position.setFromSpherical(esf).add(f.t); c.lookAt(f.t); } else { c.position.copy(camera.position); c.quaternion.copy(camera.quaternion); }
  c.updateMatrixWorld(); const id = new Map(), alvo = new THREE.WebGLRenderTarget(w, h), buf = new Uint8Array(w * h * 4);
  pares.forEach(([k, m], n) => { k.visible = filtro(m); if (k.visible) { k.matrix.makeTranslation(m.userData.base); id.set(m, n + 1); } });
  const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; renderer.localClippingEnabled = false; renderer.setRenderTarget(alvo); renderer.render(cenaSel, c); renderer.readRenderTargetPixels(alvo, 0, 0, w, h, buf); renderer.setRenderTarget(null); renderer.toneMapping = tm; renderer.localClippingEnabled = true; alvo.dispose();
  return { w, h, c, em: (m, x, y) => x >= 0 && y >= 0 && x < w && y < h && buf[(y * w + x) * 4] + buf[(y * w + x) * 4 + 1] * 256 === id.get(m) };
}
export function projetar(v) { v3.copy(v).project(camera); return { x: (v3.x + 1) / 2 * W, y: (1 - v3.y) / 2 * H, z: v3.z }; }

/* ---- laço ---- */
let ant = 0, soma = 0, n = 0, ruins = 0; export const medidor = { fps: 0 };
function rodar(agora) {
  const bruto = (agora - ant) / 1000, dt = Math.min(.05, bruto); ant = agora; comuns.uTempo.value += 0;
  const s = 1 - Math.exp(-dt * 5); desl.x += (desl.ax - desl.x) * s; desl.y += (desl.ay - desl.y) * s;
  camera.setViewOffset(W, H, desl.x, desl.y, W, H);
  if (voo) passoVoo(dt); else { if (raioAlvo) { v3.copy(camera.position).sub(controles.target); const r = v3.length(); camera.position.copy(controles.target).addScaledVector(v3.normalize(), r + (raioAlvo - r) * (1 - Math.exp(-dt * 5))); } controles.update(dt); }
  camera.lookAt(controles.target); camera.updateMatrixWorld();
  for (const f of quadro) f(dt, agora / 1000);
  renderer.render(cena, camera);
  if (bruto < 3) { soma += bruto; n++; }
  if (n >= 50 || (soma > 2.5 && n > 1)) { medidor.fps = n / soma; n = soma = 0; ruins = medidor.fps < 26 && !document.hidden ? ruins + 1 : 0; if (ruins >= 2) aliviar(); }
}
export function aliviar() { // modo leve automático
  ruins = 0; qualidade.leve = true;
  if (razao > 1) razao = 1; else if (comuns.uRelevo.value) comuns.uRelevo.value = 0; else if (razao > .7) razao = .7; else if (razao > .5) razao = .5; else return;
  medir();
}
