# BRACIA° — Bracieri d'autore

Sito one-page immersivo con scena 3D (Three.js) e animazioni legate allo scroll.

## Avvio

```bash
npm install
npm run dev      # sviluppo, http://localhost:5173
npm run build    # build di produzione in dist/
npm run preview  # anteprima della build
```

## Cosa contiene

- **Scena 3D** (`src/scene.js`): braciere in metallo procedurale, fiamma e braci con shader, braci volanti, luci pulsanti, bloom e camera che si muove con lo scroll.
- **Preloader** con contatore e sipario.
- **Sezioni**: Hero, Manifesto, Collezione, Materia, Citazione, Contatti.
- **Collezione interattiva**: i tre modelli (Tondo, Alto, Luna) cambiano il metallo del braciere in 3D.
- **Interazioni**: cursore personalizzato, bottoni magnetici, testo che appare parola per parola, contatori animati, marquee, barra di avanzamento.
- **Responsive** e rispetto di `prefers-reduced-motion`.

Tutte le texture e gli shader sono generati nel codice: non ci sono asset esterni.
