# Pendientes para la segunda etapa (post-merge A + B v1.370)

Rama de integración: `merge/a-b-v1.370`. Por decisión del equipo, en el merge **no se corrigió ningún bug**
ni se tocó el balance de v1.370. Esta lista queda para la próxima etapa.

## Bugs heredados de v1.370 (B)
1. **Las zonas nunca se activan**: `zoneScan()` está definida pero no se llama en ningún lado, por eso
   claro/arena/veneno/sombra no aparecen en partida.
2. **Zona de veneno**: si se activaran, `zoneTick` llama a `finish(false)` directo y se salta escudo y resurrección.
3. **Personajes de Pesadilla sin habilidad propia**: `SKILLS` no tiene entrada para los 6 personajes nuevos;
   `curSkill()` usa la de la Farolera.
4. **Elixir del mercader**: cobra aunque `buildChoices` no devuelva mejoras para aplicar.
5. **Errata en climas**: `fav` incluye `cr_serpiente`, que no existe (el id es `cr_viborita`).
6. **HUD angosto (W<260)**: el número de combo se superpone a los contadores de muertes y monedas.
7. **`sprName`** depende de que `IMG` (declarado más abajo) ya exista; hoy no falla porque solo se usa en partida.
8. **`PWM`** (máscara de agua del puerto) no se limpia en `resetGame`; retiene memoria entre partidas.
9. **`index-test.html`**: el desbloqueo de prueba recorre `CHARS` antes de que se agreguen los 6 personajes de
   Pesadilla, así que aparecen bloqueados en modo test. Las pruebas automáticas los desbloquean por el guardado.
10. **`index-test.html`**: el cartel "MODO TEST" tapa parcialmente el botón de habilidad (solo en la página de prueba).

## Pendientes de la parte de A (rendimiento)
1. **FPS**: `noteFps` y `updateFpsHud` actualizan las mismas estadísticas; los "drops" se cuentan dos veces.
2. **`gLights`** se sigue creando como array nuevo en cada cuadro.
3. **HUD con cámara subpíxel**: el HUD se dibuja en el mismo búfer que se desplaza, así que puede moverse hasta
   1 píxel de juego; con la escala mayor de móvil (PX ≥ 3) es más visible. Opción: dibujar el HUD en una capa aparte.
4. **Código nuevo de B sin `compact()`**: `eshots` (filter por cuadro), arrays temporales en `guardianAI` y `poiTick`.
5. **Picos al generar chunks** del puerto (`portMask`/`portDraw`) y del laberinto: medir en equipos reales.

## Decisiones abiertas
- **Versión**: el HTML dice `VER: 1.370`, pero el workflow de GitHub Pages la reemplaza al publicar por
  1.000 + 0,001 × commits desde `f35c521` (~1.02). Hay que unificar el esquema antes de publicar.
- **Botón FPS en celular vertical**: con el ancho interno < 190 px se oculta para no pisar la barra de vida
  (diseño angosto de B). En horizontal y escritorio se ve.
- **Balance de v1.370** (monedas ×0,1, XP ×0,3, vida de personajes ~½, jefe final ×2, Pesadillas ×1,9 a ×3,3):
  se mantuvo tal cual; confirmar con el equipo.
- **Rendimiento real** (60/120/144 Hz) no se midió: las pruebas corren en Chromium sin pantalla.

## Cómo correr las pruebas
```
npm install
npx playwright install chromium
npm test
```
