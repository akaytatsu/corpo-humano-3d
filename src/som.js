// Ritmo do coração e da respiração, e os sons sintetizados (Web Audio).
export const vida = { bpm: 72, mudo: localStorage.getItem('mudo') === '1', ouvir: null };
let fase = 0, resp = 0, ctx, mestre, ruido, respGanho, respFiltro, tocou = { a: false, b: false };
const pulso = (x, i, f) => x < i || x > f ? 0 : Math.sin((x - i) / (f - i) * Math.PI);
export const rpm = () => 14 + (vida.bpm - 60) * .2;             // respirações por minuto

export function ritmo(dt) {
  const ant = fase % 1; fase += dt * vida.bpm / 60; const f = fase % 1; if (f < ant) tocou = { a: false, b: false };
  if (f > .14 && !tocou.a) { tocou.a = true; if (vida.ouvir === 'coracao') tum(62, .16, .9); }
  if (f > .44 && !tocou.b) { tocou.b = true; if (vida.ouvir === 'coracao') tum(84, .1, .55); }
  resp = (resp + dt * rpm() / 60) % 1;
  const ar = resp < .42 ? .5 - .5 * Math.cos(resp / .42 * Math.PI) : .5 + .5 * Math.cos((resp - .42) / .58 * Math.PI);
  if (ctx) { const v = vida.ouvir === 'pulmao' ? (resp < .42 ? Math.sin(resp / .42 * Math.PI) * .13 : Math.sin(Math.min(1, (resp - .42) / .45) * Math.PI) * .09) : 0; respGanho.gain.setTargetAtTime(Math.max(0, v), ctx.currentTime, .05); respFiltro.frequency.setTargetAtTime(resp < .42 ? 950 : 560, ctx.currentTime, .08); }
  return { batida: { atrio: pulso(f, 0, .16), ventriculo: pulso(f, .12, .46) }, ar, fase, fluxo: vida.bpm / 72 };
}
export function ligarSom() {
  if (ctx) { ctx.resume(); return; }
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ctx = new A();
  mestre = ctx.createGain(); mestre.gain.value = vida.mudo ? 0 : .9; mestre.connect(ctx.destination);
  const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); let u = 0; for (let i = 0; i < d.length; i++) { u = .96 * u + .04 * (Math.random() * 2 - 1); d[i] = u * 6; }
  ruido = b; const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; respFiltro = ctx.createBiquadFilter(); respFiltro.type = 'bandpass'; respFiltro.Q.value = .7; respGanho = ctx.createGain(); respGanho.gain.value = 0; s.connect(respFiltro).connect(respGanho).connect(mestre); s.start();
}
function tum(freq, dur, vol) {
  if (!ctx || vida.mudo) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(), h = ctx.createOscillator(), hg = ctx.createGain();
  o.frequency.setValueAtTime(freq * 1.6, t); o.frequency.exponentialRampToValueAtTime(freq * .7, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur * 1.5);
  h.type = 'triangle'; h.frequency.setValueAtTime(freq * 3.2, t); h.frequency.exponentialRampToValueAtTime(freq * 1.4, t + dur); hg.gain.setValueAtTime(vol * .22, t); hg.gain.exponentialRampToValueAtTime(.0001, t + dur * .9); // harmônico: audível em caixas pequenas
  o.connect(g).connect(mestre); h.connect(hg).connect(mestre); o.start(t); h.start(t); o.stop(t + dur * 2); h.stop(t + dur * 2); vida.toques = (vida.toques ?? 0) + 1;
}
export function mudo(v) { vida.mudo = v; localStorage.setItem('mudo', v ? '1' : '0'); if (mestre) mestre.gain.setTargetAtTime(v ? 0 : .9, ctx.currentTime, .03); }
