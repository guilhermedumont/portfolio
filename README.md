# Site Guilherme Dumont

React, TypeScript e Vite. O efeito do retrato usa WebGL2 direto, sem lib 3D.

    npm install
    npm run dev        # desenvolvimento
    npm run build      # versão final em dist/
    npm run portrait   # refaz o recorte a partir de assets-src/guilherme-frente.webp

- `src/content/site.ts`: todos os textos e links
- `src/components/Loader.tsx`: loading com o fio de luz
- `src/sections/Hero`: layout da hero
- `src/hooks/usePortraitScene.ts`: liga o efeito ao React
- `src/lib/portrait`: motor do efeito (cena, shaders, partículas)
- `src/styles/global.css`: cores e fonte

## Conteúdo

- Textos, projetos e links: `src/content/site.ts`
- Capas dos projetos: `public/covers` (as atuais são provisórias, geradas com `npm run covers`)
- Fotos recortadas: `npm run portrait`, a partir de `assets-src`
