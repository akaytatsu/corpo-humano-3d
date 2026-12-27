// Empacota tudo em um único arquivo: corpo-humano.html
import fs from 'node:fs'; import path from 'node:path'; import { build } from 'esbuild';
const R = path.resolve(import.meta.dirname, '..'), ler = p => fs.readFileSync(path.join(R, p), 'utf8');
const js = (await build({ entryPoints: [path.join(R, 'src/principal.js')], bundle: true, minify: true, format: 'iife', target: 'es2021', write: false, legalComments: 'none' })).outputFiles[0].text;
const fonte = (nome, arq) => `@font-face{font-family:"${nome}";font-weight:200 800;font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(R, 'node_modules/@fontsource-variable', arq)).toString('base64')}) format("woff2")}`;
const css = fonte('Bricolage', 'bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2') + fonte('Atkinson', 'atkinson-hyperlegible-next/files/atkinson-hyperlegible-next-latin-wght-normal.woff2') + ler('src/estilo.css');
const man = ler('gerado/manifesto.json'), pac = Object.keys(JSON.parse(man).pacotes).map(p => `<script type="application/octet-stream" id="pac-${p}">${fs.readFileSync(path.join(R, 'gerado', p + '.bin.gz')).toString('base64')}</script>`).join('\n');
const html = ler('src/index.html').replace('/*CSS*/', () => css).replace('/*MANIFESTO*/', () => man).replace('<!--PACOTES-->', () => pac).replace('/*JS*/', () => js.replace(/<\/script/gi, '<\\/script'));
fs.writeFileSync(path.join(R, 'corpo-humano.html'), html); console.log('corpo-humano.html', (html.length / 1e6).toFixed(2), 'MB · código', (js.length / 1e3).toFixed(0), 'kB');
