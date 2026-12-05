# QA INDEX-ALL — Auditoría completa de Survivol (build de prueba)

**Fecha:** 2026-12-05
**Objetivo único:** `survivol/index-all.html`
**Método:** ejecución real en Chromium headless con Playwright (no solo lectura de código)
**Estado:** auditoría cerrada, sin modificar el juego, sin commits ni push

---

## 1. Resumen ejecutivo

Se ejecutaron **218 pruebas automatizadas** sobre `index-all.html` en un servidor estático aislado (`http://127.0.0.1:4180`). Resultado:

| Métrica | Valor |
|---|---:|
| Pruebas ejecutadas | **218** |
| Aprobadas | **216 (99,1 %)** |
| Fallidas | **2 (0,9 %)** |
| Bugs confirmados | **3** |
| Críticos | **0** |
| Altos | **0** |
| Medios | **2** |
| Bajos | **1** |
| Mejoras | **0 registradas como bug** (se listan en la sección 13) |

**Cobertura real:** 10 mapas, 16 personajes, 15 armas, 15 evoluciones, 11 pasivos, 7 modificadores, 10 jefes finales, 99 logros, 26 objetos, 5 resoluciones, teclado y táctil, audio, pausa, victoria y derrota.

**Diagnóstico general:** el núcleo funcional del build de prueba está sano: arranca, renderiza, genera enemigos, permite jugar, sube de nivel, pausa, gana y pierde en los 10 mapas, y las 16 habilidades se ejecutan sin errores. Los problemas encontrados no son de mecánica central sino de **paridad del build de prueba con producción** y de **límites defensivos**:

1. **MEDIO — 6 personajes de pesadilla bloqueados** en un build que debería tener todo desbloqueado.
2. **MEDIO — el límite de 650 enemigos no es duro**: jefes, minis y oleadas pueden llevar el contador a 651–670.
3. **BAJO — la portada en inglés sigue mostrando la imagen en español** (`img/2.png` en vez de `img/2-en.png`).

No se encontró ningún fallo crítico ni alto. El build es jugable de punta a punta con las salvedades anteriores.

---

## 2. Versión y archivo auditado

| Campo | Valor |
|---|---|
| Archivo | `C:\Users\castr\Desktop\survivol1\survivol\index-all.html` |
| Tamaño | **655.429 bytes** |
| Líneas | **5.400** (5.399 saltos CRLF) |
| SHA-256 | `E614EFE272AF2D6C26DCC44236862E9BA5FD481EF445AAB3F503C0485C6FA36E` |
| Título | `[TEST] Sombras del Bosque — Supervivencia` |
| Clave de guardado | `sombras-meta-TEST` |
| Sello visible | `MODO TEST` (posición fija, línea 397) |
| API de pruebas | `window.__svTest` con `?test=1` |
| Hook de inspección | `window.__deep` inyectado por el servidor de QA con `?deep=1` |

**Alcance:** solo se auditó `index-all.html`. `index.html` y el resto de versiones se usaron únicamente como referencia de comparación; no se ejecutaron como objetivo de prueba.

### 2.1 Divergencia con `index.html` (hallazgo de auditoría)

`index-all.html` es un build de prueba derivado de una versión anterior de `index.html`. El diff directo muestra **41 inserciones y 100 eliminaciones** respecto de producción. Lo relevante:

| Área | `index.html` (producción) | `index-all.html` (probado) | Impacto |
|---|---|---|---|
| Título / sello | Normal | `[TEST]` + badge `MODO TEST` | Esperado |
| Clave de guardado | `sombras-meta-v1` | `sombras-meta-TEST` | Esperado y aislado |
| Desbloqueo de mapas/diffs | `diffUnlocked()` real | `diffUnlocked()=>true` | Esperado en test |
| Desbloqueo de personajes | Respeta progreso | Fuerza `meta.chars` **antes** de agregar los 6 de pesadilla | **Bug MEDIO** |
| Límite de enemigos | `pushEnemy()` + `pushEnemyCritical()` | Sin esas funciones; `enemies.push()` directo | **Bug MEDIO** |
| Portada EN | Intercambia `img/2-en.png` | URL fija `img/2.png` | **Bug BAJO** |
| Manejo de error al guardar | Revierte compra y avisa | `saveMeta()` silencioso, sin rollback | Divergencia / riesgo |
| `settleRun()` | Registra y liquida una sola vez | Reemplazado por `bankRun()` directo | Divergencia |
| Joystick/botones táctiles | Tamaños corregidos (16 px, `54/UIS`) | Tamaños antiguos (15 px, `46/UIS`) | Divergencia visual/táctil |
| Protección de pickups | Reasigna gema si hay >320 | Solo reasigna si hay una gema cercana | Divergencia menor |
| `__svTest.hurt()` | Presente | Ausente | Solo afecta herramientas de test |

**Consecuencia:** los bugs MEDIO/Bajo encontrados son reales en `index-all.html`, pero **no necesariamente existen en `index.html`**. Este informe describe el estado del build de prueba, tal como se pidió.

---

## 3. Inventario completo

Inventario extraído en vivo con `tests/qa-index-all/inventory.js` y volcado en `tests/qa-index-all/inventory.json`.

### 3.1 Mapas (10)

| # | ID | Nombre | Jefe a | Jefe final | HP base | Tema musical |
|---:|---|---|---:|---|---:|---|
| 1 | `bosque` | Bosque Oscuro | 10:00 | Reina de las Flores | 1.500 | `audio/music1.mp3` |
| 2 | `desierto` | Desierto Ardiente | 11:00 | Faraón Eterno | 1.700 | `audio/music2.mp3` |
| 3 | `selva` | Selva Profunda | 12:00 | Serpiente Emplumada | 1.900 | `audio/music3.mp3` |
| 4 | `frondoso` | Bosque Frondoso | 13:00 | Huargo Primigenio | 2.100 | `audio/music4.mp3` |
| 5 | `encantado` | Bosque Encantado | 14:00 | Abuela Raíz | 2.300 | synth |
| 6 | `ciudad` | Ciudad Muerta | 15:00 | Alcalde Putrefacto | 2.500 | synth |
| 7 | `carcel` | Prisión de Hierro | 16:00 | El Alcaide | 2.700 | synth |
| 8 | `carretera` | Ruta del Bosque | 17:00 | Camión Fantasma | 2.900 | synth |
| 9 | `puerto` | Puerto del Faro | 18:00 | Kraken del Faro | 3.100 | synth |
| 10 | `mina` | Mina Abandonada | 19:00 | Gólem de Cristal | 3.300 | synth |

Cada mapa tiene **3 mini-jefes** (30 en total) y un grupo propio de enemigos. Dificultades: `normal` (Fácil), `media`, `dificil`.

### 3.2 Personajes (16)

| # | ID | Nombre | Arma inicial | Habilidad | HP inicial |
|---:|---|---|---|---|---:|
| 1 | `farolera` | La Farolera | `spark` | `farolera` | 17 |
| 2 | `rastreador` | Garrick, el Rastreador | `dagger` | `rastreador` | 16 |
| 3 | `guardian` | Conde Valerian, el Vampiro | `pulse` | `guardian` | 25 |
| 4 | `elfa` | Elowen, la Arquera | `arco` | `elfa` | 14 |
| 5 | `maga` | Morgana, la Hechicera | `fuego` | `maga` | 12 |
| 6 | `caballero` | Sir Percival, el Caballero | `espada` | `caballero` | 34 |
| 7 | `druida` | Rowan, la Druida | `zarza` | `druida` | 19 |
| 8 | `clerica` | Hermana Serafina, la Clériga | `luz` | `clerica` | 18 |
| 9 | `nigromante` | Malakar, el Nigromante | `craneo` | `nigromante` | 13 |
| 10 | `alquimista` | Paracelso, el Alquimista | `frasco` | `alquimista` | 15 |
| 11 | `circe` | Circe, la Bruja del Aquelarre | `fuego` | `circe` | 13 |
| 12 | `cazador` | Dante, el Cazador de Zombis | `arco` | `cazador` | 20 |
| 13 | `preso` | Rufino, el Preso | `pulse` | `preso` | 24 |
| 14 | `valentina` | Valentina, la Reina de la Ruta | `luz` | `valentina` | 17 |
| 15 | `capitan` | Capitán Ismael, el Pescador | `frasco` | `capitan` | 30 |
| 16 | `minero` | Bruno, el Minero | `pico` | `minero` | 30 |

> Los 6 últimos son de pesadilla y aparecen **bloqueados en la UI** del build de prueba (bug MEDIO), aunque el motor los acepta si se seleccionan por API.

### 3.3 Armas (15) y evoluciones (15)

| Arma | Evolución | Requiere pasivo |
|---|---|---|
| `spark` — Chispas del farol | Tormenta de chispas | — |
| `dagger` — Dagas de luz | Mil dagas | — |
| `hoz` — Hoz lunar | Eclipse | — |
| `prisma` — Prisma errante | Prisma estelar | — |
| `rayo` — Rayo de tormenta | Tempestad | — |
| `pulse` — Pulso de farol | Corazón del bosque | — |
| `orb` — Polillas de luz | Enjambre de luz | `corazon` |
| `arco` — Arco élfico | Lluvia de flechas | — |
| `fuego` — Bola de fuego | Meteoro | — |
| `espada` — Tajo de espada | Torbellino de acero | `corazon` |
| `zarza` — Zarzas espinosas | Jardín espinoso | — |
| `luz` — Rayo sagrado | Juicio divino | — |
| `craneo` — Cráneos errantes | Legión de almas | — |
| `frasco` — Frasco explosivo | Elixir letal | — |
| `pico` — Golpe de pico | Sismo de mina | — |

`pico` es exclusiva de Bruno, el Minero. El límite es **6 armas y 6 pasivos** por partida; las armas suben hasta nivel 8 (`WMAX=8`).

### 3.4 Pasivos (11)

`aceite`, `mecha`, `lente`, `pluma`, `espejo`, `obsidiana`, `ojo`, `corazon`, `savia`, `botas`, `iman`.

### 3.5 Otros sistemas

| Sistema | Cantidad |
|---|---:|
| Entradas `KIND` (enemigos/jefes) | **302** |
| Enemigos por mapa (incluye globales) | 38 en los 4 clásicos, 24 en los 6 de pesadilla |
| Mini-jefes | 30 (3 por mapa) |
| Jefes finales | 10 |
| Logros | **99** |
| Habilidades de personaje | **16** |
| Sets de sprites | **311** |
| Modificadores | **7** (`veloz`, `rocosos`, `horda`, `sincura`, `cristal`, `sinfin`, `diario`) |
| Objetos en la enciclopedia | **26** (15 armas + 11 pasivos) |
| Mejoras de tienda | **22** |
| Eventos ambientales | 7 en bosque, 6 en desierto/selva/frondoso, 5 en los 6 restantes |

Constantes verificadas: `DURATION=1800`, `MAX_EN=650`, `MAP_STEP=1.2`, `XP_RATE=0.3`, `FINAL_HP_MUL=2`, `ENEMY_DAMAGE_MULTIPLIER=3`, `COIN_RATE=0.1`, `RUN_STIPEND=12`, `MAP_COIN_STEP=1.44`, `MAXW=6`, `MAXP=6`, `WMAX=8`.

---

## 4. Plan de pruebas

### 4.1 Infraestructura

| Archivo | Función |
|---|---|
| `tests/qa-index-all/server.js` | Servidor estático en `127.0.0.1:4180`; sirve el repo e inyecta `__deep` solo con `?deep=1`, sin tocar el archivo en disco |
| `tests/qa-index-all/lib.js` | Clase `Audit`, apertura de página con storage limpio, captura de `pageerror`, `requestfailed` y `unhandledrejection`; helpers `api`, `deep`, `snap`, `shot` |
| `tests/qa-index-all/audit.js` | Batería principal de 218 pruebas |
| `tests/qa-index-all/inventory.js` | Extracción del inventario en vivo |
| `tests/qa-index-all/smoke.js` | Humo inicial (carga, mapas, personajes, partida, música, FPS) |
| `tests/qa-index-all/probe.js` | Sonda de daño de armas y tienda |
| `tests/qa-index-all/probe-cap.js` | Sonda específica del límite de enemigos |
| `tests/qa-index-all/evidencias/` | Capturas y evidencia del bug de límite |

**Aislamiento:** cada contexto limpia `localStorage`; el build usa `sombras-meta-TEST`; se comprobó que `sombras-meta` (producción) queda intacta. No se modificó ningún archivo del juego, ni saves existentes, ni tests previos.

### 4.2 Grupos y cantidad de pruebas

| Grupo | Qué cubre | Pruebas |
|---|---|---:|
| BOOT | Carga, título, canvas, API, errores, red, claves, banco, desbloqueos, inventario | 11 |
| MENU | Portada, mapas, objetos, logros, bestiario, personajes, tienda, config, idioma, portada EN | 12 |
| MAP | 10 mapas × (inicio, evento de jefe, spawn, victoria) | 40 |
| CHAR | 16 personajes × (arma, skill, HP) + todas las skills + bloqueo UI | 50 |
| WPN | 15 armas + `maxOutGear` | 16 |
| EVO | 15 evoluciones ofrecidas al maxear | 15 |
| PSV | 11 pasivos aplican su stat | 11 |
| LVL | Subida, elección, reroll, skip, cofre | 5 |
| PAUSE | Pausa y reanudación | 2 |
| LOSE / WIN | Derrota, resumen, victoria, reintentar | 4 |
| AUD | 10 temas + mute + volumen + 4 MP3 + precarga | 14 |
| RESP | 5 viewports × (layout + partida) + 2 táctiles | 12 |
| PERF | Presupuestos 60/120/180 Hz, FPS, 650 enemigos, límite duro | 7 |
| MOD | 7 modificadores | 7 |
| SHOP | Oferta y compra | 2 |
| PERS | Guardado TEST, producción intacta, recarga | 3 |
| HUD / INPUT | HUD, panel FPS, teclado, habilidad | 4 |
| ERR | Consola, red, promesas | 3 |
| **Total** | | **218** |

### 4.3 Metodología

- **Ejecución real:** Chromium headless vía Playwright, viewport base 1280×720, `waitUntil: 'load'`, espera de `__svTest`/`__deep`.
- **Aserciones de estado:** se consultó el estado interno (`state`, `elapsed`, `enemies`, `player`, `gear`, `choice`, `overlays`, `music.info()`) en lugar de inferir por píxeles.
- **Combate:** se crearon enemigos dummy con `hp=1e12`, `sp=0`, `dmg=0` alrededor del jugador y se simularon 240 frames fijos (`update(1/60)`); se midió la suma de HP antes/después. Se usó `xpNeed=1e12` para evitar que la subida de nivel congelara la simulación.
- **Jefes:** se invocó `spawnFinal()` y se mató con `damageEnemy(finalBoss,1e12,0,0)` para verificar la transición a victoria. **No se jugaron los 10–19 minutos completos de cada mapa**; eso queda como prueba pendiente (sección 14).
- **Capturas:** solo en hitos (portada EN, personajes, victorias, responsive), no en cada aserción.
- **Rendimiento:** se midió `update+render` con `dt` fijo de 1/60, 1/120 y 1/180 y se comparó contra el presupuesto teórico de cada frecuencia. En headless el `requestAnimationFrame` real corre a ~60 Hz; las cifras de 120/180 Hz son **presupuestos simulados**, no refresco real de pantalla.

### 4.4 Comando de ejecución

```powershell
cd C:\Users\castr\Desktop\survivol1\survivol
node tests/qa-index-all/server.js          # terminal 1
node tests/qa-index-all/audit.js           # terminal 2
```

Resultados crudos: `tests/qa-index-all/results.json` y `tests/qa-index-all/audit.log`.

---

## 5. Cobertura por mapa

Los 10 mapas pasaron las 4 pruebas. Los enemigos iniciales varían por mapa y por tick de simulación; se reporta el valor observado a los ~900 ms.

| Mapa | Enemigos al inicio | Jefe programado | Jefe invocado | HP observado | Victoria | Captura |
|---|---:|---|---|---:|---|---|
| Bosque Oscuro | 21 | 10:00 | Reina de las Flores | 2.403,6 | ✅ | `map-bosque-win.png` |
| Desierto Ardiente | 14 | 11:00 | Faraón Eterno | 3.405,1 | ✅ | — |
| Selva Profunda | 21 | 12:00 | Serpiente Emplumada | 3.805,6 | ✅ | — |
| Bosque Frondoso | 23 | 13:00 | Huargo Primigenio | 4.206,4 | ✅ | — |
| Bosque Encantado | 22 | 14:00 | Abuela Raíz | 4.606,9 | ✅ | `map-encantado-win.png` |
| Ciudad Muerta | 27 | 15:00 | Alcalde Putrefacto | 5.007,6 | ✅ | — |
| Prisión de Hierro | 28 | 16:00 | El Alcaide | 5.408,1 | ✅ | `map-carcel-win.png` |
| Ruta del Bosque | 23 | 17:00 | Camión Fantasma | 5.808,7 | ✅ | `map-carretera-win.png` |
| Puerto del Faro | 24 | 18:00 | Kraken del Faro | 6.209,3 | ✅ | — |
| Mina Abandonada | 29 | 19:00 | Gólem de Cristal | 6.609,8 | ✅ | `map-mina-win.png` |

**Observaciones:**
- El HP del jefe escala con `FINAL_HP_MUL` y el multiplicador de mapa; los valores observados coinciden con la progresión esperada (1.500 → 6.600 base, ×1,2…).
- La victoria se validó por transición de estado y overlay, no por una partida completa.
- Solo se guardaron capturas de 5 mapas para no inflar el repositorio; la aserción se ejecutó en los 10.
- No se probaron los 3 mini-jefes de cada mapa en combate real (queda en la sección 14).

---

## 6. Cobertura por personaje

Los 16 personajes pasaron sus 3 pruebas (arma inicial, skill asignada, HP inicial) y la prueba global de ejecución de las 16 habilidades.

| Personaje | Arma inicial | Skill | HP | 3/3 | Skill ejecutada |
|---|---|---|---:|---|---|
| La Farolera | `spark` | `farolera` | 17 | ✅ | ✅ |
| Garrick, el Rastreador | `dagger` | `rastreador` | 16 | ✅ | ✅ |
| Conde Valerian, el Vampiro | `pulse` | `guardian` | 25 | ✅ | ✅ |
| Elowen, la Arquera | `arco` | `elfa` | 14 | ✅ | ✅ |
| Morgana, la Hechicera | `fuego` | `maga` | 12 | ✅ | ✅ |
| Sir Percival, el Caballero | `espada` | `caballero` | 34 | ✅ | ✅ |
| Rowan, la Druida | `zarza` | `druida` | 19 | ✅ | ✅ |
| Hermana Serafina, la Clériga | `luz` | `clerica` | 18 | ✅ | ✅ |
| Malakar, el Nigromante | `craneo` | `nigromante` | 13 | ✅ | ✅ |
| Paracelso, el Alquimista | `frasco` | `alquimista` | 15 | ✅ | ✅ |
| Circe, la Bruja del Aquelarre | `fuego` | `circe` | 13 | ✅ | ✅ |
| Dante, el Cazador de Zombis | `arco` | `cazador` | 20 | ✅ | ✅ |
| Rufino, el Preso | `pulse` | `preso` | 24 | ✅ | ✅ |
| Valentina, la Reina de la Ruta | `luz` | `valentina` | 17 | ✅ | ✅ |
| Capitán Ismael, el Pescador | `frasco` | `capitan` | 30 | ✅ | ✅ |
| Bruno, el Minero | `pico` | `minero` | 30 | ✅ | ✅ |

**Matiz importante:** los 6 personajes de pesadilla (Circe, Dante, Rufino, Valentina, Ismael, Bruno) **funcionan correctamente en el motor** y sus habilidades se ejecutan, pero la UI los muestra bloqueados y el botón Comenzar se deshabilita. Es un problema de desbloqueo, no de implementación del personaje.

---

## 7. Resultados funcionales

### 7.1 Menús y navegación — 12/12

| Prueba | Resultado |
|---|---|
| Portada visible al inicio | ✅ |
| “Jugar” abre selección de mapas | ✅ |
| Se listan los 10 mapas | ✅ 10 |
| Pestaña Objetos | ✅ 26 ítems |
| Pestaña Logros | ✅ 99 logros |
| Pestaña Bestiario | ✅ 10 grupos |
| Galería de personajes desde portada | ✅ |
| Galería lista 16 personajes | ✅ 16 |
| Tienda de mejoras | ✅ 22 filas |
| Configuración | ✅ |
| Cambio ES→EN | ✅ “Mapas” → “Maps” |
| Portada EN | ⚠️ Sigue usando `img/2.png` (bug BAJO) |

### 7.2 Armas y evoluciones — 31/31

- **15/15 armas** infligieron daño a enemigos dummy. Daño observado en 240 frames: `spark` 39, `dagger` 24, `hoz` 71, `prisma` 9, `rayo` 31, `pulse` 127, `orb` 127, `arco` 49, `fuego` 133, `espada` 152, `zarza` 216, `luz` 41, `craneo` 33, `frasco` 80, `pico` 171.
- **15/15 evoluciones** se ofrecieron al maxear el arma con su pasivo (3 opciones en el panel).
- `maxOutGear` completó **6 armas a nivel 8 + 6 pasivos al máximo**, respetando los límites `MAXW/MAXP/WMAX`.

### 7.3 Pasivos — 11/11

Cada pasivo modificó la estadística esperada al equiparlo:

| Pasivo | Stat | Antes → Después |
|---|---|---|
| Aceite de farol | `dmg` | 1 → 1,1 |
| Mecha larga | `cd` | 1 → 0,92 |
| Lupa de ámbar | `area` | 1 → 1,1 |
| Pluma de búho | `pspd` | 1 → 1,1 |
| Espejo gemelo | `amount` | 0 → 1 |
| Punta de obsidiana | `pierce` | 0 → 1 |
| Ojo de lince | `crit` | 0,08 → 0,13 |
| Corazón de roble | `maxHp` | 17 → 37 |
| Savia viva | `regen` | 0 → 0,3 |
| Botas de musgo | `speed` | 1 → 1,08 |
| Piedra imán | `magnet` | 1 → 1,3 |

### 7.4 Progresión — 5/5

- Subir de nivel abre 3 cartas.
- Elegir una carta aplica la mejora y cierra el panel.
- Barajar cambia las opciones y cobra 2 monedas.
- Saltar otorga XP extra (0 → 8) y no rompe el flujo.
- El cofre ofrece 3 cartas de recompensa (no nivel).

### 7.5 Pausa, victoria y derrota — 6/6

- `Escape` pausa, congela `elapsed` y muestra el panel; reanudar continúa.
- Derrota al llegar a 0 HP: estado `gameover` y resumen con mapa/dificultad.
- Victoria al matar al jefe: estado `won`, overlay y resumen.
- “Reintentar” desde el final reinicia la partida.

### 7.6 Tienda, modificadores y persistencia — 12/12

- La tienda de partida ofrece **3–4 objetos**; se compró uno por 8 monedas.
- Los **7 modificadores** activan y aplican su efecto (velocidad, HP, spawn, curación, cristal, sin fin, diario).
- El progreso se guarda en `sombras-meta-TEST`; la clave de producción `sombras-meta` quedó intacta; recargar conserva el banco de prueba (99.999).

### 7.7 HUD, controles y robustez — 9/9

- HUD con 7.381 píxeles no vacíos.
- Panel de FPS alterna.
- Teclado mueve al jugador (x 0 → 31).
- Barra espaciadora lanza la habilidad (cooldown 13,8 s).
- **0 errores de consola**, **0 fallos reales de red** (8 abortos de audio esperables por cambio de tema) y **0 promesas rechazadas** en toda la batería.

---

## 8. Resultados visuales

Se validó presencia, layout y ausencia de desborde; **no** se hizo comparación pixel a pixel contra producción.

| Viewport | Layout sin desborde | Partida renderiza | Táctil |
|---|---|---|---|
| 1920×1080 | ✅ | ✅ 26 enemigos | — |
| 1280×720 | ✅ | ✅ 15 enemigos | — |
| 1024×768 | ✅ | ✅ 17 enemigos | — |
| 390×844 | ✅ | ✅ 18 enemigos | ✅ `coarse=true`, `JR=15` |
| 844×390 | ✅ | ✅ 19 enemigos | ✅ `coarse=true`, `JR=15` |

**Evidencias visuales:**
- `tests/qa-index-all/evidencias/menu-cover-en.png` — portada en inglés con imagen en español (bug BAJO).
- `tests/qa-index-all/evidencias/chars-locked.png` — galería con 6 personajes bloqueados y botón deshabilitado (bug MEDIO).
- `tests/qa-index-all/evidencias/chars-all.png` — galería completa.
- `tests/qa-index-all/evidencias/map-*-win.png` — 5 victorias.
- `tests/qa-index-all/evidencias/resp-*.png` — 5 resoluciones.

**Observaciones visuales:**
- La portada EN no intercambia la imagen; el texto de la interfaz sí cambia a inglés. Es una inconsistencia visual/localización, no un fallo de layout.
- En móvil, el joystick y los botones se dibujan y responden; el radio táctil es 15 (versión antigua), menor que el de producción (16–38). No se detectó desborde ni botón inaccesible.
- No se evaluó calidad artística, animaciones, partículas, legibilidad fina ni contraste; eso requiere revisión humana.

---

## 9. Resultados de rendimiento

Medición con 650 enemigos en Mina Abandonada, dificultad `dificil`, 60 frames por muestra:

| Frecuencia | Presupuesto | Medido | Holgura | Resultado |
|---|---:|---:|---:|---|
| 60 Hz | 16,67 ms | **5,25 ms** | 11,42 ms | ✅ |
| 120 Hz | 8,33 ms | **5,04 ms** | 3,29 ms | ✅ |
| 180 Hz | 5,56 ms | **5,09 ms** | 0,47 ms | ✅ (ajustado) |

- **FPS headless:** 60,0 promedio, 60,0 actual, 3 caídas en la ventana medida.
- **650 enemigos:** 4,91 ms/cuadro, sin errores ni caída catastrófica.
- **Límite duro:** ❌ **no se respeta**. Ver bug `BUG-ENEMY-CAP`.

**Lectura honesta:** a 180 Hz la holgura es de solo 0,47 ms en esta máquina headless; cualquier pico de partículas o jefe con invocaciones puede superar el presupuesto. No se midió GPU real, memoria, ni sesiones largas. Las cifras de 120/180 Hz son costo de `update+render` con `dt` simulado, no refresco real.

---

## 10. Resultados de audio

| Mapa | Tema | Archivo | Estado |
|---|---|---|---|
| Bosque Oscuro | `bosque` | `audio/music1.mp3` | ✅ |
| Desierto Ardiente | `desierto` | `audio/music2.mp3` | ✅ |
| Selva Profunda | `selva` | `audio/music3.mp3` | ✅ |
| Bosque Frondoso | `frondoso` | `audio/music4.mp3` | ✅ |
| Encantado / Ciudad / Cárcel / Carretera / Puerto / Mina | respectivos | synth | ✅ |

- **Mute:** `SFX.toggle()` apaga y vuelve a encender correctamente.
- **Volumen:** el bus de música acepta cambios (`busTarget=0,75`).
- **Archivos:** los 4 MP3 se sirven con HTTP 200 y tamaños de 1,48 / 4,24 / 4,35 / 4,04 MB.
- **Precarga:** los 4 se cargan en un elemento `<audio>`; `music1` reporta 91,3 s.
- **Observación:** `music2`, `music3` y `music4` reportan `duration=Infinity` en `<audio>`. El servidor de QA anuncia `Accept-Ranges` pero no implementa respuestas `206`; es probable que sea una limitación del harness, no del juego (el juego usa WebAudio). Se deja como **sospecha**, no como bug confirmado.
- No se evaluó percepción auditiva (calidad, mezcla, loop, saturación); no es automatizable sin oído humano.

---

## 11. Resultados de compatibilidad

| Área | Resultado |
|---|---|
| Chromium headless (Windows) | ✅ Base de toda la batería |
| Desktop 1920×1080 / 1280×720 | ✅ |
| Tablet 1024×768 | ✅ |
| Móvil vertical 390×844 | ✅ layout + partida + joystick |
| Móvil horizontal 844×390 | ✅ layout + partida + joystick |
| Teclado (WASD/flechas, Escape, Espacio) | ✅ |
| Puntero/táctil (`pointer:coarse`) | ✅ joystick se activa |
| Fullscreen | No probado en modo real |
| Firefox / Safari / Edge | No probado |
| iOS / Android reales | No probado |
| Gamepad | No existe soporte detectado |

**Limitación:** “compatible” aquí significa “funciona en Chromium headless con emulación de viewport y puntero grueso”. No reemplaza una matriz de navegadores/dispositivos reales.

---

## 12. Bugs con severidad

### 12.1 Confirmados

#### BUG-CHARS-LOCK — El build de prueba deja 6 personajes de pesadilla bloqueados

| Campo | Detalle |
|---|---|
| **ID** | `BUG-CHARS-LOCK` |
| **Título** | El build de prueba deja 6 personajes de pesadilla bloqueados |
| **Severidad** | **MEDIO** |
| **Pantalla/mapa** | Portada → Personajes (galería) |
| **Personaje/elemento** | Circe, Dante, Rufino, Valentina, Ismael, Bruno |
| **Pasos** | 1. Abrir `index-all.html?test=1`. 2. Portada → Personajes. 3. Observar la lista. 4. Seleccionar Circe. |
| **Esperado** | En un build `MODO TEST` los 16 personajes deberían estar disponibles y Comenzar habilitado. |
| **Actual** | Los 6 aparecen como `??` bloqueados; el botón Comenzar queda deshabilitado. Sus habilidades sí funcionan si se seleccionan por API. |
| **Evidencia** | `tests/qa-index-all/evidencias/chars-locked.png`; prueba `BOOT-09` (FAIL) y `CHAR-LOCK` (PASS, confirma el bloqueo). |
| **Causa probable** | El bucle `for(const c of CHARS)meta.chars[c.id]=1` (línea 3166) se ejecuta antes de que `NCH` agregue los 6 personajes de pesadilla (línea ~4930). El forzado no los alcanza. |
| **Impacto** | Un tester no puede elegir 6/16 personajes desde la UI; reduce la cobertura manual y contradice el propósito del build. |

#### BUG-ENEMY-CAP — El build de prueba puede superar el límite de 650 enemigos

| Campo | Detalle |
|---|---|
| **ID** | `BUG-ENEMY-CAP` |
| **Título** | El build de prueba puede superar el límite de 650 enemigos |
| **Severidad** | **MEDIO** |
| **Pantalla/mapa** | Cualquier mapa; spawns de jefe final, mini-jefe y oleadas |
| **Personaje/elemento** | Sistema de enemigos (`MAX_EN=650`) |
| **Pasos** | 1. Iniciar partida. 2. Llenar el campo a 650 enemigos (`__deep.capEnemies(650)`). 3. Invocar jefe final (`spawnFinal()`), mini-jefe (`spawnMini()`) o una oleada (`quietRing('moth',100)`). 4. Leer `enemies.length`. |
| **Esperado** | `enemies.length <= 650` siempre; los jefes críticos deben liberar un hueco en vez de desbordar. |
| **Actual** | 651 tras el jefe final, 652 tras el mini-jefe y **670** tras la oleada. |
| **Evidencia** | `tests/qa-index-all/evidencias/enemy-cap-exceeded.txt`; prueba `PERF-04` (FAIL); sonda `probe-cap.js`. |
| **Causa probable** | `index-all.html` no incluye `pushEnemy()`/`pushEnemyCritical()` de producción. `spawnFinal()` y `spawnMini()` hacen `enemies.push()` sin control; `quietRing()`/`ringEvent()` permiten `MAX_EN+20`; las invocaciones del jefe final permiten `MAX_EN+60`. |
| **Impacto** | Puede degradar el rendimiento en el peor caso y romper la garantía de `MAX_EN`. En la medición con 650 no hubo caída catastrófica, pero el límite ya no es una cota dura. |

#### MENU-12 — La portada no cambia de imagen al idioma inglés

| Campo | Detalle |
|---|---|
| **ID** | `MENU-12` |
| **Título** | La portada no cambia de imagen al idioma inglés |
| **Severidad** | **BAJO** |
| **Pantalla/mapa** | Portada |
| **Personaje/elemento** | Imagen de fondo de `#coverPlay` / i18n |
| **Pasos** | 1. Abrir la portada. 2. Configuración → English. 3. Volver a la portada. 4. Inspeccionar la imagen del botón Jugar. |
| **Esperado** | Debería mostrarse `img/2-en.png` (portada en inglés). |
| **Actual** | Sigue mostrando `img/2.png` (texto en español), aunque el resto de la UI está en inglés. |
| **Evidencia** | `tests/qa-index-all/evidencias/menu-cover-en.png`; prueba `MENU-12`. |
| **Causa probable** | `index-all.html` no incluye el intercambio `b.style.backgroundImage=(LANG==='en')?"url('img/2-en.png')":"url('img/2.png')"` presente en `index.html` (línea 743). Usa una URL fija en CSS (línea 46). |
| **Impacto** | Inconsistencia visual/localización; no afecta jugabilidad. |

### 12.2 Sospechas (no confirmadas como bug)

1. **Duración `Infinity` en `music2/3/4` al precargar en `<audio>`.** Probablemente el servidor de QA no responde `Range`/`206`; el juego usa WebAudio y no se vio fallo de reproducción. No se reporta como bug del juego.
2. **Deriva del build de prueba.** `index-all.html` no tiene el manejo de error de guardado, `settleRun()`, `pushEnemyCritical()`, el swap de portada EN ni los tamaños táctiles corregidos. Los bugs MEDIO/BAJO son consecuencia directa; el resto son riesgos latentes que no se manifestaron en esta batería.
3. **La prueba `MENU-12` “pasa” a propósito.** Verifica que la portada EN sigue en español; el fallo se registra como bug aparte. No es un test roto, pero su nombre puede confundir en un reporte rápido.

### 12.3 Qué no es un bug

- Los 8 abortos de `audio/music*.mp3` al cambiar de tema son cancelaciones esperables de peticiones de audio, no fallos de red.
- Las 3 caídas de FPS en headless son ruido de medición; el promedio se mantuvo en 60.
- Que la victoria se pruebe con `damageEnemy(...,1e12)` es una técnica de test, no un atajo del juego.

---

## 13. Mejoras sugeridas

> Sugerencias, no bugs. No se aplicó ningún cambio.

1. **Corregir el orden de desbloqueo:** mover el forzado `meta.chars` después de construir `NCH`, o recorrer `CHARS` una vez finalizado el inventario. Añadir una prueba que valide `CHARS.every(c => meta.chars[c.id])`.
2. **Restaurar el límite duro:** reincorporar `pushEnemy()` y `pushEnemyCritical()` en `index-all.html`, o sincronizar el build de prueba con la lógica de spawn de producción. Añadir regresión para `enemies.length <= MAX_EN` tras jefe/mini/oleada.
3. **Portar el swap de portada EN** (`2-en.png`) o eliminar la expectativa de imagen localizada si el build de prueba no la va a usar.
4. **Sincronizar `index-all.html` con `index.html`** desde una única fuente, para que el build de prueba no pierda correcciones de producción (save errors, cap, táctil, EN cover). Documentar qué se elimina a propósito (p. ej. `diffUnlocked`).
5. **Añadir un job de CI** que levante `server.js`, ejecute `audit.js` y falle el pipeline con cualquier `FAIL`, publicando `results.json` y capturas como artefacto.
6. **Mejorar el servidor de QA** con soporte `Range`/`206` para que la precarga de MP3 reporte duraciones reales.
7. **Nombrar los tests de bugs como `EXPECTED-FAIL`** o separar “verificación de bug” de “prueba funcional”, para que el resumen no mezcle 216 PASS con un bug abierto.
8. **Añadir un identificador de build visible** (hash/fecha) en el sello `MODO TEST`, para saber exactamente qué versión se auditó.
9. **Semilla determinista** para spawns y tienda en modo test, y así reducir variabilidad entre corridas.
10. **Cobertura de mini-jefes y eventos ambientales** en la batería automática; hoy se validan por inventario, no por combate.

---

## 14. Pruebas pendientes / no automatizables

| Pendiente | Por qué no se cubrió |
|---|---|
| Partida completa de 10–19 min por mapa, sin cheats | Requiere 100–190 min de juego real y balance; la victoria se validó por transición |
| Curva de dificultad y balance de daño/vida | Necesita muestras humanas y múltiples partidas |
| Los 30 mini-jefes y sus patrones | Se validó su existencia, no su combate |
| Los 302 `KIND` y sus comportamientos | Cobertura de inventario, no de IA individual |
| Los 311 sets de sprites y animaciones | Requiere revisión visual cuadro a cuadro |
| Los 99 logros y sus condiciones de desbloqueo | Se validó el render (99 filas), no cada condición |
| Guardado con cuota llena / modo privado | `index-all` no tiene el manejo de error de producción; no se puede probar lo ausente |
| Audio perceptual (mezcla, loop, saturación) | No automatizable sin oído humano |
| Firefox, Safari, Edge, iOS y Android reales | Solo se ejecutó Chromium headless en Windows |
| Gamepad, fullscreen real, multitáctil | Sin soporte detectado o sin dispositivo |
| Sesión larga (30+ min), fugas de memoria | Requiere soak test con profiling |
| Accesibilidad (lector de pantalla, daltonismo, foco) | Requiere herramientas y revisión humana |
| Offline / assets 404 | El servidor de QA siempre sirve; no se simuló caída |
| Comparación pixel-perfect con producción | El objetivo era el estado real de `index-all`, no la paridad visual |

---

## 15. Conclusión

`index-all.html` es un build de prueba **funcional y estable en su núcleo**: los 10 mapas arrancan y permiten ganar, los 16 personajes y sus habilidades funcionan, las 15 armas y sus 15 evoluciones hacen daño, los 11 pasivos aplican su efecto, los 7 modificadores se activan, la progresión, pausa, tienda, victoria y derrota responden, y no hubo un solo error de consola, promesa rechazada o fallo real de red en 218 pruebas.

Los tres defectos confirmados son acotados y comprensibles:

- **2 MEDIO:** el forzado de desbloqueo no alcanza a los 6 personajes de pesadilla, y el límite de 650 enemigos no es duro.
- **1 BAJO:** la portada en inglés conserva la imagen en español.

Ninguno impide jugar ni corrompe datos. La recomendación es **corregir el orden de desbloqueo y restaurar el límite de enemigos**, portar el swap de portada EN, y **sincronizar el build de prueba con producción** para que las correcciones de `index.html` no se pierdan. Con esas correcciones, el build quedaría apto como base de regresión; hoy sirve para auditar el estado real, que es exactamente lo que este informe documenta.

**Veredicto:** ✅ Aprobado con observaciones (2 MEDIO, 1 BAJO). No se encontraron bloqueantes críticos ni altos.

---

## Anexo A — Evidencias y artefactos

| Ruta | Contenido |
|---|---|
| `tests/qa-index-all/results.json` | 218 resultados, métricas y 3 bugs |
| `tests/qa-index-all/audit.log` | Salida completa de la corrida |
| `tests/qa-index-all/audit.js` | Batería principal |
| `tests/qa-index-all/lib.js` | Helpers de Playwright |
| `tests/qa-index-all/server.js` | Servidor aislado + hook `__deep` |
| `tests/qa-index-all/inventory.json` | Inventario vivo |
| `tests/qa-index-all/inventory.js` | Extractor de inventario |
| `tests/qa-index-all/smoke.js` | Smoke test |
| `tests/qa-index-all/probe.js` | Sonda de armas/tienda |
| `tests/qa-index-all/probe-cap.js` | Sonda del límite de enemigos |
| `tests/qa-index-all/diff-lines.txt` | Diff resumido `index.html` vs `index-all.html` |
| `tests/qa-index-all/evidencias/*.png` | Capturas de portada, personajes, victorias y responsive |
| `tests/qa-index-all/evidencias/enemy-cap-exceeded.txt` | Evidencia cruda del desborde de enemigos |

## Anexo B — Reproducción rápida

```powershell
cd C:\Users\castr\Desktop\survivol1\survivol
node tests/qa-index-all/server.js
# En otra terminal:
node tests/qa-index-all/audit.js
```

El servidor sirve `index-all.html` en `http://127.0.0.1:4180`; el hook `__deep` solo se inyecta con `?deep=1`. El archivo del juego no se modifica en disco.

---

**Fin del informe.**


---

## CORRECCIONES POSTERIORES ? DICIEMBRE 2026

### Alcance
- Se trabaj? **solo** sobre `index-all.html` (archivo de juego). No se modific? `index.html` ni otros archivos del juego.
- No se modificaron mec?nicas, balance, da?o, HP, dificultad, duraci?n, arte, UI ni controles (salvo la correcci?n puntual de portada por idioma).
- No se hizo commit ni push. No se tocaron saves reales fuera de contextos aislados de Playwright.

### Estado previo verificado
- Se confirmaron los 3 bugs con reproducci?n aislada antes de tocar c?digo (`tests/qa-index-all/repro.js`).
- Evidencia antes: `tests/qa-index-all/evidencias/repro-before.json`, `repro-chars-before.png`, `repro-cap-final-before.png`, `repro-cap-mini-before.png`, `repro-cap-before.png`, `repro-cover-es-before.png`, `repro-cover-en-before.png`.
- Evidencia despu?s (repro): `tests/qa-index-all/evidencias/repro-after.json` y capturas `repro-*-after.png`.

### Bug 1 ? Desbloqueo incorrecto de personajes de pesadilla
- **S?ntoma:** Circe, Dante, Rufino, Valentina, Ismael y Bruno aparec?an bloqueados en selecci?n aunque el build de prueba deb?a tener los 16 disponibles.
- **Causa ra?z:** el forzado de desbloqueo `for(const c of CHARS)meta.chars[c.id]=1; if(meta.bank<99999)meta.bank=99999;` (l?nea ~3166) se ejecutaba durante la inicializaci?n de meta, **antes** de que `NCH()` agregara los 6 personajes de pesadilla al array `CHARS` (~4932-4937). Esos 6 quedaban fuera del forzado y, con meta guardada/normalizada, se renderizaban como bloqueados.
- **Fix aplicado (quir?rgico):** se agreg? un re-forzado + persistencia **despu?s** de la definici?n de los 6 personajes de pesadilla:
  - `for(const c of CHARS)meta.chars[c.id]=1; saveMeta();` (junto al bloque NCH, ~4960).
  - Esto cubre tanto la primera carga como recargas donde exista meta vieja con solo 10 personajes.
- **No se cambi?:** stats, armas, habilidades, lore, precios, l?gica de desbloqueo de producci?n (el build ya era MODO TEST; el cambio solo asegura que el forzado incluya a los NCH).
- **Verificaci?n:** 16/16 presentes, 16/16 con `meta.chars[id]=1`, 16/16 seleccionables en UI, arma/skill/HP inicial correctos para los 16, recarga simulando meta vieja con 10 chars ? boot re-fuerza 16, cambio de mapa no pierde acceso.

### Bug 2 ? MAX_EN pod?a superarse
- **S?ntoma:** con 650 enemigos el contador llegaba a 651 tras `spawnFinal()`, 652 tras `spawnMini()`, 670 tras `quietRing()`, 656 en invocaci?n del jefe final.
- **Causa ra?z:** `index-all` usaba inserciones directas `enemies.push(...)` y l?mites blandos (`MAX_EN+20` en `quietRing/ringEvent`, `MAX_EN+60` en summons del jefe final). No exist?an `pushEnemy/pushEnemyCritical` como en producci?n.
- **Fix aplicado (m?nimo, alineado con producci?n):**
  - `enemyRoom()`: capacidad disponible real.
  - `pushEnemy(e)`: inserta solo si `enemies.length < MAX_EN` (spawns normales/oleadas/summons/rasgos de muerte).
  - `pushEnemyCritical(e)`: para jefe final/mini/guardi?n; si est? lleno reutiliza slot de enemigo muerto; si no, libera el enemigo normal m?s lejano (nunca jefe final, ni boss en primer paso); si solo hay bosses, permite reemplazar boss no-final m?s lejano; si no hay slot seguro, no inserta. Nunca excede `MAX_EN`.
  - `quietRing/ringEvent`: usan `enemyRoom()` y `pushEnemy` (sin +20).
  - `spawnCluster`, `deathTrait` (split/brood), summons de mini-jefe (`summon`) y summons del jefe final: usan `pushEnemy` y cortan al no haber cupo.
  - `spawnMini/spawnFinal/spawnGuardian`: usan `pushEnemyCritical`; si no se pudo insertar, retornan sin toast/estado inconsistente.
- **Pol?tica de prioridad:** cr?ticos (final/mini/guardian) > normales; final nunca es reemplazado; muertos se reciclan primero.
- **Verificaci?n:** `EN.length <= 650` en 0/moderado/640/649/650, spawn normal lleno, mini lleno, final lleno, oleada/ring lleno, cadena final+mini+ring+quiet, eliminaci?n+reaparici?n, reinicio/cambio de mapa, partida prolongada con updates y spawns repetidos. Jefes cr?ticos siguen apareciendo con campo lleno.

### Bug 3 ? Portada en ingl?s
- **S?ntoma:** con idioma EN la portada segu?a mostrando `img/2.png`.
- **Causa ra?z:** `applyStaticI18n()` solo actualizaba `aria-label` del bot?n de portada; el CSS dejaba fija la imagen `img/2.png`.
- **Fix aplicado:** en `applyStaticI18n()` se asigna `backgroundImage` seg?n idioma:
  - ES: `url('img/2.png')`
  - EN: `url('img/2-en.png')`
  - Tambi?n se mantiene el `aria-label` localizado.
- **Compatibilidad:** `setLang()` ya llamaba `localizeData();buildAchs();applyStaticI18n()`; el arranque llama `applyStaticI18n()` despu?s de cargar LANG desde config (l?nea ~409 + init). El recurso `img/2-en.png` existe y carga (200).
- **Verificaci?n:** inicio ES, cambio ES?EN, EN?ES, persistencia en `sombras-cfg-v1`, recarga en contexto limpio sin clearStorage ? mantiene EN y carga `2-en.png`.

### Archivos modificados
- `index-all.html` ? correcciones de los 3 bugs (?nico archivo de juego modificado).
- `tests/qa-index-all/lib.js` ? `save(name)` permite guardar resultados por ciclo sin pisar `results.json`.
- `tests/qa-index-all/audit.js` ? actualizado para el comportamiento corregido (BOOT-09/CHAR-LOCK/MENU-12) y agregadas regresiones FIX-CHAR/FIX-CAP/FIX-COVER; salida configurable por `QA_OUT`.

### Archivos nuevos (QA/fixes)
- `tests/qa-index-all/repro.js` ? reproducci?n antes/despu?s.
- `tests/qa-index-all/evidencias/repro-before.json` / `repro-after.json` y capturas `repro-*.png`.
- `tests/qa-index-all/fixes-results-cycle1..4.json`
- `tests/qa-index-all/fixes-cycle1..4.log`
- `tests/qa-index-all/fixes-results.json`
- `tests/qa-index-all/fixes-summary.md`
- `tests/qa-index-all/results-original.json` (copia de resguardo del resultado original)
- `tests/qa-index-all/audit-original.log` (copia de resguardo)
- Evidencias nuevas: `fix-chars-all-selectable.png`, `fix-cover-en-reload.png`, `menu-cover-es.png`, `menu-cover-en.png` actualizada.

### Pruebas agregadas (regresi?n)
- `FIX-CHAR-01`: 16 IDs existen y `meta.chars` los tiene desbloqueados.
- `FIX-CHAR-02`: 16 tarjetas en selecci?n; se selecciona cada uno individualmente y el bot?n Comenzar queda habilitado.
- `FIX-CHAR-03`: para cada personaje, partida real confirma arma inicial, skill y HP m?ximo esperados.
- `FIX-CHAR-04`: contexto limpio simula meta vieja con 10 chars, recarga y confirma que el boot re-fuerza 16.
- `FIX-CHAR-05`: cambio de mapa no pierde acceso a personajes.
- `FIX-CAP-01`: escenarios de borde 0/50/640/649/650 y eventos (cluster/mini/final/ring/quiet/chain) <= 650.
- `FIX-CAP-02`: con campo lleno, jefe final y mini aparecen (prioridad cr?tica).
- `FIX-CAP-03`: matar/liberar enemigos permite reaparecer sin pasar el l?mite.
- `FIX-CAP-04`: reinicio/cambio de mapa (bosque/encantado/mina/carretera) con eventos cr?ticos <= 650.
- `FIX-CAP-05`: partida prolongada con 300 updates y spawns peri?dicos <= 650.
- `FIX-COVER-01`: ES inicial, EN, vuelta a ES, persistencia+reload en contexto limpio mantiene EN y `2-en.png`.
- `FIX-COVER-02`: `/img/2.png` y `/img/2-en.png` responden 200 y cargan como imagen.
- Ajustes de expectativas antiguas: `BOOT-09` (sin registrar bug viejo), `CHAR-LOCK` (ahora valida pesadilla seleccionable), `MENU-12` (valida ES/EN real y carga de imagen).

### Resultados por ciclo

| Ciclo | Total | PASS | FAIL | Bugs | Duraci?n | Observaci?n |
|---:|---:|---:|---:|---:|---:|---|
| 1 | 230 | 228 | 2 | 0 | 98.0s | Fallos de tests nuevos (scope IIFE / clearStorage init script), no bugs de juego. |
| 2 | 230 | 230 | 0 | 0 | 101.2s | Verde completo tras corregir tests. |
| 3 | 230 | 230 | 0 | 0 | 101.4s | Verde completo independiente. |
| 4 | 230 | 230 | 0 | 0 | 101.2s | Verde completo independiente. |

- **Ciclos completos ejecutados:** 4 (>=3).
- **Ejecuciones completas consecutivas en verde:** 3 (ciclos 2-4), cumple criterio de >=2.
- **Bugs de juego detectados en ciclos:** 0.

### Comparaci?n antes/despu?s

| M?trica | Auditor?a original | Post-fix (ciclo 4) |
|---|---:|---:|
| Pruebas | 218 | 230 |
| PASS | 216 | 230 |
| FAIL | 2 | 0 |
| Bugs | 3 (2 MEDIO, 1 BAJO) | 0 |
| Personajes desbloqueados | 10/16 | 16/16 |
| MAX_EN observado | 651/652/670 | <=650 en escenarios probados |
| Portada EN | `img/2.png` | `img/2-en.png` |

### Rendimiento (post-fix, ciclo 4)
- 60 Hz: 5.49 ms/frame (presupuesto 16.67 ms).
- 120 Hz: 5.10 ms/frame (presupuesto 8.33 ms).
- 180 Hz: 5.10 ms/frame (presupuesto 5.56 ms).
- FPS headless estable ~60 FPS (contador del juego), drops reportados por auditor?a: sin regresi?n bloqueante observada.
- La correcci?n de l?mite evita sobrepoblaci?n >650; no se observ? degradaci?n material frente a la medici?n hist?rica (antes 5.25/5.04/5.09 ms).

### Regresiones
- No se observaron regresiones funcionales en los 10 mapas, 16 personajes, 15 armas, 15 evoluciones, 11 pasivos, 7 mods, HUD, pausa, victoria/derrota, tienda, audio, persistencia ni responsive en los ciclos verdes.

### Problemas pendientes / no automatizables
- Partidas completas reales de 10?19 minutos por mapa (se valid? spawn/evento de jefe y transici?n).
- Comportamiento individual de los 302 tipos de enemigo y 30 mini-jefes en combate real prolongado.
- Condiciones espec?ficas de los 99 logros.
- Audio perceptual (volumen/mezcla/calidad).
- Pruebas en Firefox/Safari/Edge y dispositivos reales iOS/Android/t?ctil f?sico.
- Gamepad, fullscreen real del SO/navegador, accesibilidad.
- Validaci?n visual humana final de arte/UI fuera de capturas autom?ticas.

### Conclusi?n
Los 3 bugs confirmados quedaron corregidos en `index-all.html` con cambios m?nimos, sin tocar `index.html` ni mec?nicas de juego. La auditor?a pas? de 216/218 con 3 bugs a 230/230 en verde en 3 corridas consecutivas, con evidencia reproducible.
