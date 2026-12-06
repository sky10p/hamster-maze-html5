# Hamster Maze · Antes y después

Vídeo editable de 50 segundos en español. La composición `HamsterMaze`
compara capturas reales de la revisión original `b370e50` y la primera
versión modernizada `0d72952`, con dos extractos de juego hechos a partir de fotogramas
del navegador después de cada acción.

[Ver o descargar el vídeo en MP4](hamster-maze-before-after.mp4) · 1080p, 30 fps.

## Previsualización

Desde la carpeta `video/`, con Node.js 24 LTS y pnpm 12:

1. Ejecuta `pnpm install --frozen-lockfile`.
2. Ejecuta `pnpm dev --no-open --port=3031`.
3. Abre <http://localhost:3031/HamsterMaze> y pulsa Play.

El montaje y los tiempos están en `src/Composition.tsx` y los recursos
en `public/`. Para volver a renderizar el MP4, usa
`pnpm exec remotion render src/index.ts HamsterMaze out/hamster-maze-before-after.mp4`.

## Repetir las capturas

Con Chromium, FFmpeg y ambas compilaciones estáticas disponibles:

```text
node tools/capture.mjs <dist-b370e50> <dist-0d72952> <ruta-de-chromium>
```

Usa las compilaciones de esas dos revisiones, servidas localmente.
El script sigue las posiciones leyendo el Canvas de `0d72952`; el tablero
SVG posterior no se usa en este vídeo. La semilla y el reloj se fijan
en el navegador de captura para reproducir los movimientos y la aparición
de fruta. La captura no modifica el proyecto del juego.
