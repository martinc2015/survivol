# Segunda etapa: estado de los pendientes (post-merge A + B v1.370)

Rama de trabajo: `etapa2/correcciones-musica` (respaldo del punto de partida: `respaldo/pre-etapa2-8a92f35`).
El balance de v1.370 (monedas, XP, jefes, dificultad, precios y recompensas) no se modificó.

## Corregido en la segunda etapa
| # | Problema | Dónde (index.html) |
|---|----------|--------------------|
| 1 | Mercader inaccesible (fuera del carril de la Carretera, dentro de paredes de la Cárcel) | `merchSpot()` nuevo, usado por `spawnMerchant()`: misma elipse 120×90, celda libre y alcanzable (BFS de 6 px con el radio del jugador y el carril), 30 intentos y ubicación alternativa segura |
| 2 | Los 6 personajes de Pesadilla usaban la habilidad de la Farolera | `SKILLS`: circe, cazador, preso, valentina, capitan, minero |
| 3 | Las zonas nunca se activaban | `zoneTick()` llama a `zoneScan()` solo al cambiar de chunk (`zoneKey`) |
| 4 | El veneno llamaba a `finish(false)` y se salteaba escudo/revivir | `poisonHurt()`: respeta modo prueba, invulnerabilidad; el golpe letal pasa por `hurtPlayer()` (escudo → revivir → derrota) |
| 5 | El elixir cobraba aunque no tuviera efecto | `elixirCan()`, `shopCan()`, `SHOP[].can`, `shopBuy()` (cobra solo si la compra se completa), `openShop()` y `shopCard()` |
| 6 | Errata `cr_serpiente` | `NWX` → `cr_viborita` |
| 7 | Combo encima de los contadores en HUD angosto | `drawHudExtras()` (W < 260: el combo baja a y = 44) |
| 8 | `PWM` no se limpiaba | `resetGame()` → `PWM.clear()` |
| 9 | Cartel MODO TEST sobre el botón de habilidad | `index-test.html`: el cartel pasa a la izquierda, centrado en vertical |
| 10 | Caídas de FPS contadas dos veces | `updateFpsHud()` solo muestra; `noteFps()` acumula |
| 11 | `gLights` nuevo en cada cuadro | `addLight()` + `gLPool`: se reutilizan el array y sus entradas |
| 12 | HUD temblando con la cámara subpíxel | HUD y joystick en un lienzo propio (`hudCv`) sin desplazamiento; `toView()` sin `camFX/camFY` |
| 13 | Recorte de props con W/H | `render()`: props con `ox+W+1` / `oy+H+1` (la vista mide W+1×H+1). Enemigos y chunks ya eran correctos |

Además, el claro curativo (zona `claro`) respeta el modificador "Sin curación" y las mejoras de curación,
igual que las bayas y manantiales.

## Música del primer mapa
- `audio/music1.mp3` (MP3 externo, ruta relativa). Reemplaza solo el ambiente del Bosque (`THEMES.bosque.file`).
- La Carretera, que copiaba la base musical del Bosque, conserva su música sintetizada.
- Un solo `<audio>` en loop, enrutado por WebAudio con su propia ganancia (con `file://` usa el volumen del
  elemento). Respeta volumen de música, silencio (M), interruptor de música (N) y el autoplay del navegador.
- Se pausa en pausa y en la pestaña oculta, y se reanuda al volver. Se detiene y rebobina al terminar la partida,
  al ir al menú y al cambiar a otro mapa. El secuenciador no suena mientras el tema activo es el MP3.

## Siguen pendientes
1. **`sprName`** depende de que `IMG` (declarado más abajo) ya exista; hoy no falla porque solo se usa en partida.
2. **`index-test.html`**: los 6 personajes de Pesadilla siguen bloqueados en modo test (el desbloqueo recorre
   `CHARS` antes de que se agreguen). Las pruebas los desbloquean por el guardado.
3. **Rendimiento de B**: `eshots` (filter por cuadro), arrays temporales en `guardianAI` y `poiTick`, picos al
   generar chunks del puerto y del laberinto. Medir en equipos reales (60/120/144 Hz).
4. **Poción del mercader**: se puede comprar con la vida llena (no se tocó: no era parte del pedido).
5. **Zonas en Pesadillas**: v1.370 les asigna zonas (`Object.assign(ZONE_K, …)`); en la Carretera algunas quedan
   fuera del carril y en la Cárcel pueden caer sobre muros (solo efecto visual o inaccesible, no bloquean).
6. **Artefacto de Pages**: publica `qa-evidence/` (~194 MB), tests, informes y `index-test.html`.

## Decisiones abiertas
- **Versión**: el HTML dice `VER: 1.370`; el workflow la reemplaza al publicar (1.000 + 0,001 × commits desde `f35c521`).
- **Botón FPS en celular vertical**: oculto con ancho interno < 190 px.

## Cómo correr las pruebas
```
npm install
npx playwright install chromium
npm test
```
`tests/merge-validation.spec.js` (60, merge A+B) y `tests/etapa2.spec.js` (segunda etapa).
