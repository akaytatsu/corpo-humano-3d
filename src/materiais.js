// Materiais de tecido vivo: relevo e manchas procedurais, corte, brilho e modo "fantasma".
import * as THREE from 'three';

// tipo: 0 liso · 1 fibras (músculo) · 2 lóbulos (pulmão) · 3 vasinhos · 4 osso
const P = (cor, tipo = 0, rug = .42, extra = {}) => ({ cor, tipo, rug, ...extra });
const PALETA = {
  coracao: { 'ventriculo-esquerdo': P('#9e2f28', 5, .32), 'ventriculo-direito': P('#a83a31', 5, .32), 'atrio-direito': P('#b9594d', 3, .38), 'atrio-esquerdo': P('#c06456', 3, .38), valvas: P('#f0dcc0', 0, .4), 'musculos-papilares': P('#c46a5c', 1), aorta: P('#cf3a30', 0, .32), 'tronco-pulmonar': P('#4668b4', 0, .32), coronarias: P('#e2392b', 0, .28), 'veias-cardiacas': P('#4668b4', 0, .3) },
  vasos: { aorta: P('#cf3a30', 0, .32), arterias: P('#cc2f28', 0, .32), 'veias-cavas': P('#4464ae', 0, .32), veias: P('#3f5fab', 0, .32), 'arterias-pulmonares': P('#4668b4', 0, .32), 'veias-pulmonares': P('#d2413a', 0, .32) },
  pulmoes: { '*': P('#d98a84', 2, .5), bronquios: P('#eadfc6', 0, .45) },
  traqueia: { '*': P('#e3cdb8', 0, .42) },
  laringe: { '*': P('#dcdccb', 0, .38), epiglote: P('#e6b9a2', 3), aritenoides: P('#d3d6c6') },
  diafragma: { '*': P('#a8483d', 1, .45) },
  rins: { '*': P('#8f362b', 3, .3) }, ureteres: { '*': P('#ead08f') }, bexiga: { '*': P('#dda48f', 3, .36) }, uretra: { '*': P('#ead08f') },
  lingua: { '*': P('#cf6c66', 6, .5) }, esofago: { '*': P('#c97f70', 1, .42) }, estomago: { '*': P('#d8937f', 3, .34) },
  figado: { '*': P('#7d2f25', 0, .26), 'lobo-caudado': P('#8c3a2d', 0, .28) },
  vesicula: { vesicula: P('#64833c', 3, .28), 'ductos-biliares': P('#86a951') },
  pancreas: { pancreas: P('#e2b583', 6, .44), 'ducto-pancreatico': P('#8fae5c') },
  'intestino-delgado': { duodeno: P('#cf8570', 3, .34), jejuno: P('#e0a08e', 3, .34), ileo: P('#d88f7d', 3, .34) },
  'intestino-grosso': { '*': P('#c98a74', 3, .36), tenias: P('#e8c2aa'), apendice: P('#d98f78', 3), reto: P('#bf7a66', 3) },
  baco: { '*': P('#75283b', 3, .3) }, timo: { '*': P('#e0ab9b', 6) }, hipofise: { '*': P('#e0907c', 3) }, tireoide: { '*': P('#963d32', 6, .34) }, suprarrenais: { '*': P('#e0ad50', 6) },
  encefalo: { '*': P('#e0b6a6', 3, .4), 'substancia-branca': P('#ecdccb', 0, .5), 'corpo-caloso': P('#f3eadb'), cerebelo: P('#d3a090', 0, .42), 'tronco-encefalico': P('#e6cdb4') },
  medula: { medula: P('#f0e2bf'), 'nervos-espinais': P('#eed47e'), 'cauda-equina': P('#eed47e') },
  olhos: { esclera: P('#f4f0ea', 3, .22, { veia: .35 }), cornea: P('#dff2f7', 0, .05, { vidro: .06 }), iris: P('#7a4a22', 5, .4), cristalino: P('#f2f6ea', 0, .06, { vidro: .4 }), 'humor-vitreo': P('#d9eef2', 0, .08, { vidro: .16 }), coroide: P('#7a2c20', 3), retina: P('#c9683a', 3), 'nervo-optico': P('#efd98c'), 'musculos-do-olho': P('#b14a40', 1) },
  testiculos: { testiculos: P('#e2c1ad', 3), epididimos: P('#cf917e'), 'ductos-deferentes': P('#ead9b8') },
  prostata: { prostata: P('#c98270', 6), 'vesiculas-seminais': P('#dcb190', 6) },
  utero: { 'corpo-do-utero': P('#cc7a70', 3, .34), 'colo-do-utero': P('#d9958a', 0, .3), 'canal-vaginal': P('#d9a196', 1) },
  ovarios: { ovarios: P('#ecd8ca', 6, .36), 'tubas-uterinas': P('#d88f86', 3), fimbrias: P('#c9655f') },
  rim: { capsula: P('#d99a8a', 0, .2, { vidro: .18 }), cortex: P('#a94d3f', 0, .36), colunas: P('#c0705a', 0, .4), piramides: P('#7c2824', 1, .34), papilas: P('#ecb79c'), hilo: P('#e6c07f') },
  pele: { pele: P('#c08a68', 0, .55), 'labios-sobrancelhas': P('#7d4638', 0, .5), cabelo: P('#1e1613', 1, .6) },
  musculos: { '*': P('#96392f', 1, .42) },
  esqueleto: { '*': P('#e9dec6', 4, .55), discos: P('#a9c0c4', 0, .4) },
};
PALETA.olho = PALETA.olhos;
export const receita = (org, parte) => PALETA[org]?.[parte] ?? PALETA[org]?.['*'] ?? P('#cccccc');

export const comuns = { uTempo: { value: 0 }, uRelevo: { value: 1 } };
const RUIDO = /* glsl */`
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float rd(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float celula(vec3 x){vec3 i=floor(x),f=fract(x);float a=9.,b=9.;for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++)for(int l=-1;l<=1;l++){vec3 g=vec3(l,j,k);vec3 o=vec3(h31(i+g),h31(i+g+7.7),h31(i+g+3.1));float d=length(g+o-f);if(d<a){b=a;a=d;}else if(d<b)b=d;}return b-a;}
float altura(vec3 p){
  p*=uEsc;
  if(uTipo<.5) return rd(p*38.)*.5+rd(p*90.)*.25;
  if(uTipo<1.5) return rd(p*vec3(70.,7.,70.))*.6+rd(p*vec3(150.,16.,150.))*.2;
  if(uTipo<2.5) return smoothstep(0.,.2,celula(p*21.))*.38+rd(p*80.)*.2;
  if(uTipo<3.5) return rd(p*30.)*.4+rd(p*75.)*.3;
  if(uTipo<4.5) return rd(p*26.)*.35+rd(p*110.)*.4;
  if(uTipo>5.5) return smoothstep(.25,.75,rd(p*17.))*.55+rd(p*46.)*.42+rd(p*110.)*.16;
  {vec3 q=vec3(p.x*.8+p.y*.6,p.y*.8-p.x*.6,p.z);return rd(q*vec3(44.,12.,44.))*.42+rd(p*70.)*.2;}
}`;

export function criarMaterial(org, parte) {
  const r = receita(org, parte), cor = new THREE.Color(r.cor).offsetHSL(0, -.07, -.012);
  const plano = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e4), corte = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e4);
  const m = new THREE.MeshPhysicalMaterial({ color: cor, roughness: r.rug, clearcoat: r.tipo === 4 || org === 'pele' ? .08 : r.tipo === 2 ? .22 : .42, clearcoatRoughness: .32, sheen: org === 'pele' ? .4 : 0, side: THREE.DoubleSide, transparent: true, clippingPlanes: [plano, corte] });
  if (org === 'pele' && parte === 'cabelo') m.clearcoat = .2;
  const u = m.userData.u = { uTipo: { value: r.tipo }, uEsc: { value: 1 }, uRoupa: { value: org === 'pele' && parte === 'pele' ? 1 : 0 }, uFant: { value: 0 }, uAlfa: { value: 1 }, uBrilho: { value: 0 }, uTinta: { value: new THREE.Color('#ffffff') }, uVidro: { value: r.vidro ?? 0 }, uPulso: { value: 0 }, uVeia: { value: r.veia ?? 1 }, uCarne: { value: cor.clone().multiplyScalar(.62) } };
  m.userData.plano = plano; m.userData.corte = corte;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u, comuns);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float cav; varying vec3 vP; varying float vCav;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position; vCav=cav;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vP; varying float vCav; uniform float uEsc,uRoupa,uTipo,uFant,uAlfa,uBrilho,uVidro,uPulso,uVeia,uTempo,uRelevo; uniform vec3 uTinta,uCarne;\n${RUIDO}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float mancha=rd(vP*4.)*.6+rd(vP*11.)*.4;
        diffuseColor.rgb*=mix(.8,1.16,mancha);
        diffuseColor.rgb*=mix(1.,clamp(1.+vCav*.75,.42,1.2),.95);
        if(uTipo>5.5) diffuseColor.rgb*=mix(.86,1.08,rd(vP*uEsc*17.));
        float roupa=0.;
        if(uRoupa>.5&&uFant<.5&&abs(vP.x)<1.84){roupa=step(-2.55+.12*abs(vP.x),vP.y)*step(vP.y,1.12);float barra=step(.98,vP.y)+step(vP.y,-2.38);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.028,.062,.078),vec3(.05,.1,.12),clamp(barra,0.,1.))*(1.+.25*sin(vP.y*180.)*sin(vP.x*180.)),roupa);}
        if(uRelevo>.5){
          if(uTipo>.5&&uTipo<1.5) diffuseColor.rgb*=mix(.8,1.12,rd(vP*vec3(60.,5.,60.)));
          else if(uTipo>4.5) diffuseColor.rgb*=mix(.84,1.1,rd(vP*vec3(34.,14.,34.)));
          else if(uTipo>1.5&&uTipo<2.5) diffuseColor.rgb*=mix(.8,1.04,smoothstep(0.,.12,celula(vP*21.)));
          else if(uTipo>2.5&&uTipo<3.5){vec3 q=vP*7.+rd(vP*5.)*1.6;float v=abs(rd(q)-.5);float v2=abs(rd(q*2.3+4.)-.5);float l=(1.-smoothstep(0.,.035,v))*.55+(1.-smoothstep(0.,.03,v2))*.3;diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.72,.3,.3),l*uVeia*.7);}
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if(uRelevo>.5&&uFant<.9){float e=.004,h0=altura(vP);vec3 g=vec3(altura(vP+vec3(e,0,0))-h0,altura(vP+vec3(0,e,0))-h0,altura(vP+vec3(0,0,e))-h0)/e;g=(viewMatrix*vec4(g,0.)).xyz;normal=normalize(normal-.0085/uEsc*(g-dot(g,normal)*normal));}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        float ndv=abs(dot(normalize(vNormal),normalize(vViewPosition)));
        float borda=pow(1.-ndv,2.2);
        if(!gl_FrontFacing&&uFant<.5) gl_FragColor.rgb=mix(gl_FragColor.rgb,uCarne,.72);
        gl_FragColor.rgb+=uTinta*uBrilho*(.1+borda*.95);
        float onda=pow(.5+.5*sin(length(vP-vec3(.1,4.3,.2))*4.2-uTempo*6.2832),8.);
        gl_FragColor.rgb+=diffuseColor.rgb*onda*uPulso*1.1;
        float solido=uVidro>0.?uVidro+borda*.6:1.;
        vec3 fc=mix(diffuseColor.rgb,uTinta,.35)*(.4+borda*1.25);
        fc+=diffuseColor.rgb*onda*uPulso;
        gl_FragColor=vec4(mix(gl_FragColor.rgb,fc,uFant),mix(solido,.07+borda*.62,uFant)*uAlfa);`);
  };
  m.customProgramCacheKey = () => 'tecido6';
  return m;
}
