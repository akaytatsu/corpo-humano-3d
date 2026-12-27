# Corpo Humano 3D

Apresentação interativa para o 8º ano. Tudo está em um arquivo só: **`corpo-humano.html`**.

**Abrir no navegador:** https://akaytatsu.github.io/corpo-humano-3d/

## Como usar
1. Dê dois cliques em `corpo-humano.html`. Funciona sem internet, no Chrome, Edge ou Firefox atualizados.
2. Para levar à escola, copie só esse arquivo para um pen drive.
3. Clique em **Começar** e aperte **F** para tela cheia.

| Tecla | O que faz |
|---|---|
| ← → (ou passador de slides) | órgão ou passo anterior e próximo |
| Esc | volta |
| 1, 2, 3, 4 | pele, músculos, esqueleto, órgãos |
| O | lista de órgãos com busca |
| M | liga e desliga o som |
| R | mostra ou oculta o sistema reprodutor (a escolha fica guardada no navegador) |

Computador lento: o modo leve liga sozinho. Também dá para ligar em **Ajustes**.

## Como mudar os textos
Os textos ficam em `src/dados/orgaos.js`. Depois de editar, com o [Node.js](https://nodejs.org) instalado, rode na pasta do projeto:

    npm install
    npm run montar

O `corpo-humano.html` é gerado de novo.

## Pastas
- `src/`: código, estilo e textos
- `gerado/`: modelos 3D já otimizados
- `modelos-originais/`: modelos baixados. Só servem para `npm run modelos`; pode apagar se não for refazer o 3D
- `scripts/`: preparam os modelos e montam o arquivo final

## Limites do modelo
- Tireoide, medula espinal, nervos espinais, alvéolo e néfron foram modelados para esta apresentação e são ilustrativos.
- A fonte não traz os músculos do rosto nem o reto do abdome.
- O contorno do corpo é o de um atlas masculino, inclusive ao mostrar os órgãos femininos.
- A posição do útero e dos ovários no corpo é aproximada, porque vêm de outro atlas.

## Créditos (manter ao compartilhar)
- BodyParts3D, © The Database Center for Life Science, licença [CC Atribuição 4.0 Internacional](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html). Malhas modificadas.
- HuBMAP CCF 3D Reference Object Library / [Human Reference Atlas](https://humanatlas.io), licença CC BY 4.0. Malhas modificadas.
- three.js e meshoptimizer (MIT); fontes Bricolage Grotesque e Atkinson Hyperlegible Next (SIL OFL).
