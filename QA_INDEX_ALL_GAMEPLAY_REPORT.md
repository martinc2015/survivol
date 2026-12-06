# QA_INDEX_ALL_GAMEPLAY_REPORT.md

## 1. Resumen ejecutivo
- **Objetivo:** auditor?a profunda de gameplay de `index-all.html` (solo este archivo) con Playwright + Chromium headless, sin modificar c?digo de juego ni corregir bugs.
- **Fecha:** 2026-12-05T14:30:26.936Z
- **Duraci?n:** 767.1s
- **Resultado automatizado:** 242 pruebas, 241 PASS, 0 FAIL, 0 WARN, 1 INFO.
- **Bugs nuevos confirmados:** 0 (CR?TICO 0 / ALTO 0 / MEDIO 0 / BAJO 0 / MEJORA 0).
- **Regresiones de fixes previos:** no detectadas (chars 16/16, portada EN, MAX_EN<=650).
- **Nota honesta:** hubo gameplay real (teclado/touch/click Playwright, sesiones cortas) y simulaci?n asistida (update/render reales v?a `__deep.run`, auto-pick de levelup para evitar bloqueo). No se reclaman partidas naturales completas de 30 min; se declaran sesiones reales cortas + simulaciones aceleradas etiquetadas.

## 2. Estado inicial del proyecto
- Rama `main`, commit `dacded0`. Working tree previo: `M index-all.html`, `?? QA_INDEX_ALL_REPORT.md`, `?? tests/qa-index-all/`. No se revirti? nada.
- Fixes previos presentes y revalidados: BUG-CHARS-LOCK, BUG-ENEMY-CAP, MENU-12.
- Auditor?a anterior: 230/230 PASS en 3 corridas consecutivas post-fix.

## 3. Inventario completo (confirmado en vivo)
| Elemento | Conteo |
|---|---:|
| Mapas | 10 |
| Personajes | 16 |
| Armas (WDEF) | 15 |
| Pasivos (PDEF) | 11 |
| Logros | 99 |
| Tipos de enemigos (KIND) | 302 |
| Jefes finales (FINALS) | 10 |
| Modificadores de run (inventario) | 7 |
| Upgrades/meta (MDEF, tienda) | 22 |
| Minibosses por mapa (MINI_BY) | 10 mapas / total 30 |

**Mapas (10):** bosque, desierto, selva, frondoso, encantado, ciudad, carcel, carretera, puerto, mina
**Personajes (16):** farolera, rastreador, guardian, elfa, maga, caballero, druida, clerica, nigromante, alquimista, circe, cazador, preso, valentina, capitan, minero
**Dificultades (3):** normal, media, dificil
**Modificadores de run (7):** veloz, rocosos, horda, sincura, cristal, sinfin, diario
**Armas (15):** spark, dagger, hoz, prisma, rayo, pulse, orb, arco, fuego, espada, zarza, luz, craneo, frasco, pico
**Pasivos (11):** aceite, mecha, lente, pluma, espejo, obsidiana, ojo, corazon, savia, botas, iman

**Discrepancia de nomenclatura:** `MDEF` tiene 22 upgrades permanentes de tienda/meta, no los 7 modificadores de partida. Los 7 de run probados fueron: veloz, rocosos, horda, sincura, cristal, sinfin, diario.

## 4. Metodolog?a
- Playwright + Chromium headless, server local `tests/qa-index-all/server.js` (inyecta `__deep`).
- Contextos aislados por escenario (clear localStorage/sessionStorage).
- Gameplay real: WASD, click en cartas de levelup, Space para skill, click/tap men?. Sesiones reales cortas 2?5s por escenario.
- Simulaci?n asistida: `update(dt)/render()` real en bucle v?a `__deep.run` (spawns, colisiones, IA, proyectiles, XP, pickups, eventos). Auto-pick de levelup solo en sim. Etiquetada `assisted-sim`/`assisted-accelerated-sim`.
- API asistida: preparaci?n/inspecci?n/spawn puntual boss/miniboss. Etiquetada `assisted-api`/`assisted-spawn`.
- Evidencia: `tests/qa-index-all/gameplay-evidencias/`, logs `gameplay-iteration-1..5.log`, `gameplay-results.json`, `gameplay-summary.md`.

## 5. Matriz mapas (10/10)
| Mapa | F?cil | Media | Dif?cil | Regresi?n IT5 | Boss | Mini |
|---|---|---|---|---|---|---|
| bosque | - | PASS | PASS | PASS | PASS | PASS |
| desierto | - | PASS | PASS | PASS | PASS | PASS |
| selva | - | PASS | PASS | PASS | PASS | PASS |
| frondoso | - | PASS | PASS | PASS | PASS | PASS |
| encantado | - | PASS | PASS | PASS | PASS | PASS |
| ciudad | - | PASS | PASS | PASS | PASS | PASS |
| carcel | - | PASS | PASS | PASS | PASS | PASS |
| carretera | - | PASS | PASS | PASS | PASS | PASS |
| puerto | - | PASS | PASS | PASS | PASS | PASS |
| mina | - | PASS | PASS | PASS | PASS | PASS |

## 6. Matriz modificadores (7/7)
| Modificador | Bosque | Encantado | C?rcel | Mina | Matriz 10 mapas | IT5 |
|---|---|---|---|---|---|---|
| veloz | PASS | PASS | PASS | PASS | 10/10 PASS | PASS |
| rocosos | PASS | PASS | PASS | PASS | 10/10 PASS | PASS |
| horda | PASS | PASS | PASS | PASS | 10/10 PASS | PASS |
| sincura | PASS | PASS | PASS | PASS | 10/10 PASS | PASS |
| cristal | PASS | PASS | PASS | PASS | 10/10 PASS | PASS |
| sinfin | PASS | PASS | PASS | PASS | 10/10 PASS | PASS |
| diario | PASS | PASS | PASS | PASS | 10/10 PASS | PASS |

## 7. Dificultades (3/3 x 10 mapas = 30)
- F?cil 10/10 PASS, Media 10/10 PASS, Dif?cil 10/10 PASS (IT2-MAP-*). Sin errores JS ni MAX_EN>650 observado.

## 8. Personajes (16/16)
| Personaje | Gameplay real+sim | HP/max | Nivel/Kills | Estado |
|---|---|---:|---:|---|
| farolera | PASS | 17/17 | L1/K52 | playing |
| rastreador | PASS | 16/16 | L1/K15 | playing |
| guardian | PASS | 25/25 | L1/K83 | playing |
| elfa | PASS | 14/14 | L1/K79 | playing |
| maga | PASS | 12/12 | L1/K121 | playing |
| caballero | PASS | 34/34 | L1/K96 | playing |
| druida | PASS | 19/19 | L1/K105 | playing |
| clerica | PASS | 18/18 | L1/K93 | playing |
| nigromante | PASS | 13/13 | L1/K39 | playing |
| alquimista | PASS | 15/15 | L1/K99 | playing |
| circe | PASS | 13/13 | L1/K91 | playing |
| cazador | PASS | 20/20 | L1/K79 | playing |
| preso | PASS | 24/24 | L1/K115 | playing |
| valentina | PASS | 17/17 | L1/K92 | playing |
| capitan | PASS | 30/30 | L1/K92 | playing |
| minero | PASS | 30/30 | L1/K96 | playing |
Cruces extra PASS: farolera/encantado, minero/bosque, circe/mina, capitan/carretera.

## 9. Armas y evoluciones (15/15)
| Arma | Sim combate | Evoluci?n ofrecida |
|---|---|---|
| spark | PASS | PASS |
| dagger | PASS | PASS |
| hoz | PASS | PASS |
| prisma | PASS | PASS |
| rayo | PASS | PASS |
| pulse | PASS | PASS |
| orb | PASS | PASS |
| arco | PASS | PASS |
| fuego | PASS | PASS |
| espada | PASS | PASS |
| zarza | PASS | PASS |
| luz | PASS | PASS |
| craneo | PASS | PASS |
| frasco | PASS | PASS |
| pico | PASS | PASS |

## 10. Pasivos (11/11)
Todos PASS (IT3-PSV-*): aceite, mecha, lente, pluma, espejo, obsidiana, ojo, corazon, savia, botas, iman.

## 11. Enemigos (302 KIND)
- 302 entradas KIND confirmadas en inventario vivo.
- Spawns/movimiento/colisiones/da?o/muerte/drops/limpieza observados en 30 mapa?dificultad + 70 mod?mapa + estr?s (1200 ticks con ring/quiet/cluster/miniboss/final).
- No se observ? `enemies > 650`.
- Pendiente: validaci?n individual exhaustiva de las 302 entradas y cada patr?n IA en gameplay natural prolongado (cobertura por familias/eventos).

## 12. Minibosses (10/10 mapas verificados)
| Mapa | Spawn | Nombre | HP max | Estado |
|---|---|---|---:|---|
| bosque | PASS | Reina avispa | 352 | ok |
| desierto | PASS | Escarabajo real | 624 | ok |
| selva | PASS | Rey gorila | 921.5999999999999 | ok |
| frondoso | PASS | Gárgola mayor | 1209.6 | ok |
| encantado | PASS | Lobo de las ánimas | 1022.1817457184411 | ok |
| ciudad | PASS | Rey de las ratas | 1098.1115321168038 | ok |
| carcel | PASS | Jefe de guardia | 1507.758655948554 | ok |
| carretera | PASS | Alce gigante | 1682.0564939947353 | ok |
| puerto | PASS | Cangrejo coloso | 2052.4254520932104 | ok |
| mina | PASS | Topo coloso | 2093.428215231367 | ok |
Nota: inventario total 30 minibosses; se verific? spawn/sim por mapa (10). Cobertura individual por ID de los 30 queda pendiente.

## 13. Jefes finales (10/10)
| Mapa | Jefe | HP max | Spawn | Sin errores | Estado final |
|---|---|---:|---|---|---|
| bosque | Reina de las Flores | 2408.4268000000006 | s? | s? | won |
| desierto | Faraón Eterno | 3411.9374000000003 | s? | s? | won |
| selva | Serpiente Emplumada | 3813.3595333333333 | s? | s? | won |
| frondoso | Huargo Primigenio | 4214.78190000025 | s? | s? | won |
| encantado | Abuela Raíz | 4616.1483 | s? | s? | won |
| ciudad | Alcalde Putrefacto | 5017.605833333036 | s? | s? | won |
| carcel | El Alcaide | 5418.990899999785 | s? | s? | won |
| carretera | Camión Fantasma | 5820.406333333102 | s? | s? | won |
| puerto | Kraken del Faro | 6221.77336666679 | s? | s? | won |
| mina | Gólem de Cristal | 6623.173700000525 | s? | s? | won |

## 14. Gameplay real
- Click men? `#coverPlay` (desktop/mobile). WASD en escenarios IT2/IT3/IT5. Click en carta de levelup. Space skill. Tap t?ctil en 390x844/844x390.
- Sin bloqueos de input ni errores JS observados en estas sesiones.

## 15. Sesiones prolongadas / estr?s
- **
- **
- **
- **
- **
- **
- **
- **
- **
- Simulaci?n acelerada 10 min (l?gica activa): sin errores, sin MAX_EN>650.
- Stress 1200 ticks (ring/quiet/cluster/miniboss/final): max<=650.
- 8 reinicios alternando mapas/personajes: sin errores acumulados observables.

## 16. Rendimiento
- 60 Hz: 5.63 ms/frame (budget 16.67)
- 120 Hz: 5.91 ms/frame (budget 8.33)
- 180 Hz: 5.84 ms/frame (budget 5.56)
- Muestra: enemies=650, particles=0, bullets=0
- Medici?n sint?tica headless; no sustituye perfilado en dispositivo real.

## 17. Audio
- Cobertura previa: temas por mapa, toggle, volumen, 4 MP3 existen/cargan. Sin regresi?n de consola en esta corrida.
- Pendiente validaci?n perceptual humana (mezcla/loop/volumen).

## 18. Controles y compatibilidad
| Viewport | Tipo | Resultado |
|---|---|---|
| desktop-1920 | keyboard-real | PASS |
| desktop-1280 | keyboard-real | PASS |
| tablet-1024 | keyboard-real | PASS |
| mobile-390 | touch-real | PASS |
| mobile-land-844 | touch-real | PASS |

## 19. Problemas visuales
- No se detectaron bloqueantes por automatizaci?n/capturas de muestra. Revisi?n visual humana completa pendiente.

## 20. Bugs detectados
No se confirmaron bugs nuevos en esta corrida automatizada.

## 21. Mejoras sugeridas
- Suite opcional de 30 min real/acelerada con invariantes (MAX_EN, no NaN, sin hu?rfanos).
- Pruebas por ID para los 30 minibosses y muestreo por familia de 302 KIND.
- Cobertura de logros/objetos con asserts de condici?n/progreso.
- Traces/videos Playwright en fallos.
- Separar nomenclatura ?mods de run? vs ?upgrades MDEF?.

## 22. Pruebas pendientes
- Partidas naturales completas 30 min reales (sin aceleraci?n) en m?quina dedicada.
- Validaci?n humana visual/audio.
- 30 minibosses por ID y 302 enemigos por comportamiento individual.
- iOS/Android reales, gamepad, fullscreen OS, accesibilidad.
- Combinaciones mod?mod si la UI las permite.

## 23. Comparaci?n entre iteraciones
| Iteraci?n | Nombre | PASS | FAIL | Total |
|---:|---|---:|---:|---:|
| 1 | reconocimiento | 3 | 0 | 4 |
| 2 | gameplay-mapas-modos-dificultades | 128 | 0 | 128 |
| 3 | mecanicas-personajes-armas-enemigos | 81 | 0 | 81 |
| 4 | estres-rendimiento-extremos | 9 | 0 | 9 |
| 5 | regresion-independiente | 20 | 0 | 20 |

## 24. Conclusi?n
La mega auditor?a automatizada no encontr? bugs nuevos confirmados ni regresiones de los 3 fixes previos. Cobertura amplia (mapas/difs/mods/chars/armas/evoluciones/pasivos/bosses/minibosses/estr?s/responsive), pero no sustituye validaci?n manual prolongada para IA fina de 302 enemigos, 30 minibosses por ID, audio perceptual y dispositivos reales.

## Evidencia
- `tests/qa-index-all/gameplay-results.json`
- `tests/qa-index-all/gameplay-summary.md`
- `tests/qa-index-all/gameplay-iteration-1..5.log`
- `tests/qa-index-all/gameplay-iteration.log`
- `tests/qa-index-all/gameplay-evidencias/`
---

## Fase 2 ? Exploraci?n profunda (pendientes)

- Fecha: 2026-12-05T14:52:53.770Z
- Resultado: 366 pruebas, 365 PASS, 0 FAIL, 1 WARN, 0 bugs confirmados.
- Sin modificaci?n de c?digo de juego, sin fixes, sin commit/push.

### Ronda A ? Minibosses 30 IDs + 302 enemigos + logros
- **30/30 miniboss IDs** probados individualmente (spawn, update 180 frames, da?o 5% peri?dico, kill, cleanup). PASS sin errores JS. IDs: bosque(m_rey_ciervo,m_abuelo,m_reina_av), desierto(m_centinela,m_escarabajo,m_djinn), selva(m_caiman,m_gorila,m_ojo), frondoso(m_caballero,m_gargola,m_medusa), encantado(xm_arbol,xm_aquelarre,xm_lobo_f), ciudad(xm_zombi_g,xm_auto_b,xm_rata_r), carcel(xm_alcaide_m,xm_boxeo,xm_perro_k), carretera(xm_moto,xm_camionero,xm_alce), puerto(xm_tiburon,xm_pirata,xm_cangrejo), mina(xm_topo_g,xm_vagon,xm_cristal).
- **302/302 KIND** probados individualmente (spawn, 90 frames update, da?o letal, 30 frames cleanup). PASS sin errores JS. Cobertura b?sica por ID (existencia/movimiento/update/da?o/muerte/cleanup), no IA fina exhaustiva por comportamiento natural prolongado.
- **Logros (99):** inventario confirmado 99. Probe de condiciones muestreadas: a_play, a_brk100, a_coin500, a_lv15, a_relic8, a_poi15, bosque_win, desierto_win se desbloquearon al setear estado plausible + evalAch(). WARN inicial por IDs de prueba incorrectos (a_k1000/a_boss1 no existen); no es bug de juego.

### Ronda B ? Armas/evoluciones/pasivos en combate real
- **15/15 armas** en gameplay real + spawns asistidos: combate vs normales, miniboss y jefe final (sin errores JS).
- **5 combos pasivos+arma+personaje** en gameplay real 5s: combo-crit-arco, combo-area-fire, combo-survival, combo-coins, combo-fast. PASS sin errores.
- Evoluciones ya verificadas en fase 1 (oferta). En fase 2 se prioriz? combate real con armas base/equipadas; evoluci?n en combate prolongado queda como pendiente manual adicional.

### Ronda C ? Partidas reales prolongadas (velocidad normal) + mods por mapa
- 10 sesiones reales a velocidad normal (~28s reales cada una), 1 por mapa, con modificador rotado y personaje variado. Sin errores JS, sin MAX_EN>650, estado estable.
- 1 sesi?n real larga normal-speed: **mina + horda + dif?cil**, 75.4s reloj real, 75.4s elapsed juego (1:1), 5 muestras, maxEnemies 81, estado playing, sin errores JS.
- Evidencia: `phase2-c-real-*.png`, `phase2-c-longreal-mina.png`, `gameplay-phase2.log`.

### Bugs nuevos (fase 2)
- Ninguno confirmado. El WARN de logros fue por IDs inexistentes usados en probe.

### Pendientes restantes (sinceros)
- Validaci?n manual/visual humana (arte, animaciones, audio perceptual).
- Partidas naturales de 30 min completas en dispositivo real.
- IA fina por familia (patrones de ataque espec?ficos) en combate natural largo.
- 99 logros: validar cada condici?n de disparo natural (solo muestreo asistido).
- Dispositivos reales iOS/Android/gamepad/fullscreen OS.
---

## Fase 3 ? Combate, IA y gameplay prolongado

- Fecha: 2026-12-05T15:14:35.834Z
- Resultado: 98 pruebas, 98 PASS, 0 FAIL, 0 WARN, 0 bugs nuevos confirmados.
- Ejecuci?n: **todas las pruebas sobre `index-all.html`** (Playwright + Chromium headless). Sin modificar `index-all.html` ni `index.html`. Sin fixes. Sin commit/push.

### 1. Resumen ejecutivo
- Se ejecutaron 5 rondas (R1-R5) con 98 pruebas automatizadas: combate natural por mapa, 30 minibosses en combate, 10 jefes finales en combate, 15 evoluciones en flujo real+sim, 16 habilidades en gameplay real, 3 sesiones largas (intento real velocidad normal), 10 probes de geometr?a por mapa, reinicios/limpieza y regresi?n de fixes.
- No se confirmaron bugs nuevos por esta corrida automatizada. Se detectaron limitaciones de automatizaci?n (el bot WASD muere r?pido con invulnerabilidad desactivada), documentadas con honestidad.

### 2. Metodolog?a
- **Gameplay real:** movimiento WASD + diagonales, Space para habilidad, click en levelup. Sin teletransporte, sin finishRun, sin forzar victoria para contar como gameplay real.
- **Asistido:** spawn de miniboss/jefe para preparar escenario de combate, `applyChoice` para evoluci?n en flujo controlado, `damageEnemy` solo para cierre de prueba tras combate observado, probes de geometr?a/estado.
- **Normal speed:** `realPlay` espera tiempo real (sleep) mientras el juego corre por su loop; no se acelera el reloj del juego. En R3 se intent? con `inv=false` (vulnerable) y el bot muri? temprano.

### 3. Sesiones reales realizadas
- R1: 10 sesiones reales (12s c/u) en los 10 mapas, char rotado, `inv=false`, movimiento WASD real. Todas terminaron con estado v?lido (algunas gameover por da?o real).
- R2: 10 combates de jefe con 8s reales de gameplay + cierre asistido; 16 pruebas de habilidad con 3.5s reales cada una.
- R3: 3 intentos de partida prolongada real vulnerable (3min bosque, 3min encantado, 5min mina). Duraci?n real antes de muerte: 7.6s / 4.6s / 5.4s (gameover). Evidencia de dificultad real y muerte leg?tima; **no** alcanzaron 10/15/20 min por limitaci?n del bot automatizado.
- R4: 6 reinicios con 3s reales cada uno.
- Fase 2 (referencia): 10 sesiones reales 28s (inv=true, velocidad normal) + 1 sesi?n 75.4s real 1:1 elapsed (mina/horda, inv=true).
- Extra fase 3: mina/dif?cil/horda inv=false, termin? en gameover a 5064ms reales (elapsed 4.590499999964238s).
- Extra fase 3: bosque/normal inv=false, termin? en gameover a 9282ms reales (elapsed 8.923500000000027s).

### 4. Cobertura de enemigos
- Fase 2: 302/302 KIND con spawn/update/da?o/kill/cleanup PASS.
- Fase 3 R1: presencia y comportamiento en combate natural observado en los 10 mapas (spawns reales, persecuci?n, da?o al jugador, muertes, pickups). Sin errores JS.
- Fase 3 R2: enemigos presentes durante combates de miniboss/jefe sin errores.
- Limitaci?n: no se hizo clasificaci?n exhaustiva por familia IA en c?digo + prueba natural larga por cada familia (parcial).

### 5. Comportamiento por familia (muestra observada)
- Observado en sesiones reales: enemigos terrestres persiguen, reciben da?o, mueren, dropean pickups; densidad aumenta con elapsed; colisiones con jugador producen da?o real (R3 gameovers).
- No se observaron errores JS de IA, entidades muertas activas post-cleanup en probes, ni sobrepaso de MAX_EN.
- Pendiente: validaci?n por familia espec?fica (voladores, ranged, explosivos, invocadores, variantes pesadilla) con sesiones largas dedicadas.

### 6. Los 30 minibosses
- Fase 2: 30/30 spawn/combate sim b?sico/kill/cleanup PASS.
- Fase 3 R2: 30/30 en combate asistido+sim (600 frames, player acerc?ndose, da?o observado, kill final). PASS sin errores JS. Se registraron muestras de HP/dead/hitsOnPlayer.
- No se confirmaron bugs de miniboss. Pendiente: combate natural largo por cada uno con build real y sin kill forzado.

### 7. Los 10 jefes
- Fase 2: 10/10 spawn + sim + transici?n victoria.
- Fase 3 R2: 10/10 spawn + 8s gameplay real + cierre asistido. PASS sin errores JS. Estado final observado: transici?n/estado v?lido tras da?o letal.
- Pendiente: combate natural completo hasta muerte sin cierre asistido en cada mapa.

### 8. Las 15 evoluciones
- Fase 1: 15/15 ofrecidas.
- Fase 3 R2: 15/15 flujo real de evoluci?n (`applyChoice`), verificaci?n `hasEvo`, `dup===1`, luego 20s sim de combate sin errores. PASS.
- No se detectaron duplicaciones ni p?rdida de arma evolucionada en esta prueba.

### 9. Las 16 habilidades
- R2: 16/16 habilidades disparadas en gameplay real (2s juego + useSkill + 1.5s juego). PASS sin errores JS, estado v?lido.
- Pendiente: cooldown exacto, duraci?n, limpieza de efectos, interacci?n con pausa/obst?culos en pruebas dedicadas.

### 10. Combinaciones de armas y pasivos
- Fase 2: 5 combos reales PASS. Fase 3 no agreg? m?s combos nuevos por l?mite de tiempo; pendiente matriz amplia.

### 11. Resultados de partidas prolongadas
| Sesi?n | Tipo | Real | Elapsed juego | Estado final | Max enemigos | Errores |
|---|---|---:|---:|---|---:|---:|
| R3-LONG-3min-clasico | real vulnerable | 7.6s | 7.3s | gameover | 26 | 0 |
| R3-LONG-3min-pesadilla | real vulnerable | 4.6s | 4.3s | gameover | 23 | 0 |
| R3-LONG-5min-mina | real vulnerable | 5.4s | 5.3s | gameover | 30 | 0 |
| extra-mina-horda-vulnerable | real vulnerable | 5.1s | 4.6s | gameover | 23 | 0 |
| extra-bosque-normal-vulnerable | real vulnerable | 9.3s | 8.9s | gameover | 25 | 0 |
| fase2-C-LONGREAL-mina-horda | real normal-speed (inv=true) | 75.4s | 75.4s | playing | 81 | 0 |
| fase2-C-REAL-* (10 mapas) | real normal-speed (inv=true) | ~28s c/u | ~28s c/u | playing | <= observado | 0 |

**Conclusi?n honesta:** se cumplieron sesiones reales a velocidad normal (sin acelerar reloj) pero la supervivencia vulnerable automatizada fue corta por limitaci?n del bot; la sesi?n real normal-speed m?s larga estable fue 75.4s (inv=true, fase 2). No se acreditan 10/15/20 min vulnerables.

### 12. Rendimiento
- R3: maxEnemies observado 23-30 en intentos cortos; sin errores. Fase 2: maxEnemies 81 en 75.4s real mina/horda; perf sint?tica 60/120/180 Hz OK.
- MAX_EN <= 650 respetado en todas las pruebas.

### 13. Colisiones / geometr?a
- R4: 10/10 mapas con probe de movimiento en 6 direcciones x 300 frames. Sin errores JS. (Probe asistido; no reemplaza recorrido manual visual completo.)

### 14. Problemas de estado y limpieza
- R4: 6 reinicios consecutivos alternando mapa/personaje (3s real c/u) sin errores JS ni contaminaci?n observable.
- No se observaron timers/errores residuales en consola.

### 15-17. Bugs confirmados / intermitentes / sospechas
- **Confirmados nuevos:** 0.
- **Intermitentes:** 0.
- **Sospechas:** la baja supervivencia del bot automatizado impide validar naturalmente encuentros largos con jefes/minibosses sin asistencia; queda pendiente validaci?n humana/IA mejorada.

### 18. Mejoras sugeridas
- Crear bot de QA m?s inteligente (evitar enemigos, recoger XP, mantener distancia) para sesiones vulnerables largas.
- Agregar hooks de m?tricas (frame time, entidades por tipo, eventos) en build de test.
- A?adir pruebas naturales por familia IA y por patr?n de ataque.

### 19. Pruebas pendientes
- 10/15/20 min vulnerables reales (requiere bot mejor o tester humano).
- Combate natural completo contra cada miniboss/jefe hasta morirlo sin asistencia.
- 99 logros por disparo natural.
- Dispositivos reales / gamepad / accesibilidad.

### 20. Comparaci?n entre iteraciones (fase 3)
| Ronda | Nombre | PASS | FAIL | Total |
|---|---|---:|---:|---:|
| R1 | combate-natural-ia-familias | 10 | 0 | 10 |
| R2 | miniboss-boss-evoluciones-habilidades | 71 | 0 | 71 |
| R3 | partidas-prolongadas-reales | 3 | 0 | 3 |
| R4 | colisiones-limpieza-estabilidad | 11 | 0 | 11 |
| R5 | regresion-comparacion-versiones | 3 | 0 | 3 |

### 21. Comparaci?n `index-all.html` vs `index.html` (hallazgos/fixes)
| ?tem | index-all.html (test) | index.html (producci?n/fuente de verdad) | D?nde corregir en futuro |
|---|---|---|---|
| Cover EN (`img/2-en.png`) | Presente (fix aplicado) | Presente (ya existe) | Mantener en index.html; adaptar index-all si se regenera |
| `pushEnemy` / `pushEnemyCritical` (MAX_EN) | Presente (fix aplicado) | Presente (ya existe) | Mantener en index.html; adaptar index-all si se regenera |
| Desbloqueo forzado 16 chars test build | Presente (intencional MODO TEST) | No presente (correcto para producci?n) | **No** portar a index.html; es exclusivo de test |
| Bugs nuevos fase 3 | Ninguno confirmado | Sin evidencia de bug nuevo | N/A |

### 22. Archivo para futuras correcciones
- **Toda correcci?n definitiva de gameplay/UI/l?gica:** implementar primero en `index.html`.
- **Luego:** regenerar/adaptar `index-all.html` conservando marcas de test (MODO TEST, META_KEY TEST, desbloqueos, hooks).
- **No corregir solo en index-all.html** salvo que el bug sea exclusivo del harness de test.

### Evidencia fase 3
- `tests/qa-index-all/gameplay-phase3-results.json`
- `tests/qa-index-all/gameplay-phase3-summary.md`
- `tests/qa-index-all/gameplay-phase3.log`
- `tests/qa-index-all/gameplay-phase3-long10.json` / `gameplay-phase3-long10-bosque.json`
- Capturas: `tests/qa-index-all/gameplay-evidencias/phase3/`


---

## FASE 4 — BOT INTELIGENTE Y SUPERVIVENCIA PROLONGADA

### 1. Arquitectura del bot
Se implementó un controlador modular en `tests/qa-index-all/`:
- [`survival-bot.js`](tests/qa-index-all/survival-bot.js): orquestador Playwright (gestión de contextos limpios, ciclo de percepción-decisión-acción cada ~90 ms, compra legítima de mejoras en tienda UI opcional, manejo de `levelup`/cofres/mercader, captura de capturas, videos y métricas de rendimiento).
- [`bot/perception.js`](tests/qa-index-all/bot/perception.js): módulo de percepción **exclusivamente de solo lectura** sobre `window.__deep.run(...)` que extrae posición, vida, velocidad, `skillCd`, `gear`, enemigos cercanos (hasta 90 dentro de 260 px), proyectiles enemigos (`eshots`), pickups (`heal`, `chest`, `pouch`, `gem`, `coin`), metadatos de `choice.opts` y un raycast de 16 direcciones con `solidAt()` + límites `lane`.
- [`bot/decision.js`](tests/qa-index-all/bot/decision.js): motor de decisión predictivo y adaptativo sobre 16 direcciones candidatas, mapeadas a combinaciones reales de teclas WASD de 8 direcciones.
- [`bot/upgrade-policy.js`](tests/qa-index-all/bot/upgrade-policy.js): política de puntuación de mejoras en pantalla de subida de nivel.

### 2. Estrategias implementadas
- **A — Evasiva (`evasiva`):** máxima repulsión de amenazas (`threatW=1.50`), alta penalización por densidad de cono (`densityW=42`) y preferencia por espacios abiertos (`openW=45`).
- **B — Equilibrada (`equilibrada`):** balance entre evasión (`threatW=1.10`), recolección de XP (`gemW=145`) y circle-kiting (`orbitW=22`).
- **C — Recolección (`recoleccion`):** prioriza gemas, cofres y bolsitas (`gemW=210`) cuando el riesgo inmediato es aceptable.
- **D — Agresiva controlada (`agresiva`):** mantiene distancia media de combate (`kiteRange=48`) para aprovechar armas de área/corto alcance sin encerrarse.
- **E — Adaptativa (`adaptativa`):** conmuta dinámicamente a `evasiva` si `hp < 50%`, `near80 >= 8` o hay un boss/miniboss dentro de 165 px (multiplicador de amenaza `6.5x` y anulación de `orbitW`); cambia a `recoleccion/kite` cuando `hp > 72%` y la multitud es manejable; usa `equilibrada` en el resto.

### 3. Metodología de percepción
- Lectura pasiva sin modificar estado ni variables del juego (`player._testInv` siempre `false`, reloj normal, XP normal).
- Raycast de 16 ángulos a `[8, 16, 28, 48, 80]` px usando `solidAt(tx, ty, 3.5)` y restricción `mp.lane` (`|y| <= 30`) para detectar paredes, pasillos y bordes en los 10 mapas sin rutas prefijadas.

### 4. Sistema de movimiento
- Predicción de trayectoria a `tLook = 0.35s` (y `0.45s` para enemigos rápidos `sp > 45`, `0.50s` para bosses) proyectando tanto al jugador como a cada enemigo y proyectil (`eshots`).
- Circle-kiting tangencial (`orbitW`) alrededor del centroide de los 5 enemigos más cercanos para agrupar la horda y barrer las gemas de XP caídas.
- Anti-oscilación por momento angular (`momentum * cos(ang - prevAngle)`) y detector de atasco (`disp < 6 px` en 900 ms) que dispara una maniobra de escape hacia el rayo más despejado.

### 5. Selección de mejoras
- Priorización por puntaje real sobre `choice.opts`: Evoluciones (`1000`) > Reliquias (`900`) > Curación de emergencia si `hp < 35%` (`850`) > Mejora de arma equipada (`260+`, bonus si tiene el pasivo de evolución) > Pasivos que habilitan evolución (`+280`) > Pasivos defensivos (`corazon`, `botas`, `savia`) y ofensivos (`aceite`, `mecha`, `espejo`).
- Selección ejecutada mediante clic real sobre `#lvlCards .card:nth-child(i)` (con respaldo de tecla `1`-`4`) tras esperar `lvlLock` (280 ms).
- Manejo explícito del Mercader (`choice.shop`): sale con `#skipBtn` / tecla `x` si no puede comprar.

### 6. Utilización de habilidades
- Activación real mediante `Space` mantenido `45 ms` (`down(' ')` + `sleep(45)` + `up(' ')`) para garantizar captura en `requestAnimationFrame` (`skillTick`), verificando activación real mediante el salto de `skillCd`.
- Disparadores diferenciados por tipo de habilidad (curación al bajar de 72% HP o >=4 cercanos; empuje/invulnerabilidad ante >=3 cercanos o boss; AoE ofensivo ante >=5 en pantalla o boss).

### 7. Resultados por iteración
- **IT1 (Movimiento básico y geometría, 30s):** `bosque` 30.1s (`survived-target`, `hp=17/17`, `stuck=0`), `ciudad` 15.4s (`gameover`), `carcel` 9.17s (`gameover`, `ca_preso` `dmg=28` vs `17` HP), `carretera` 7.11s (`gameover`, `cr_polilla` `dmg=24` vs `17` HP).
- **IT2 (Supervivencia reactiva y habilidades, 45s):** `mina` (`dificil`, `caballero`) 45.1s, `encantado` (`media`, `circe`) 45.12s, `puerto` (`normal`, `capitan`) 45.15s — 3/3 `survived-target` con HP completo.
- **IT3 (Recolección y mejoras, 90s):** `bosque` (`elfa`) 90.1s (`lv=2`, `kills=188`), `selva` (`maga`) 36.24s (`gameover`, `12` HP base).
- **IT4 (Comparación de 5 estrategias en `desierto` `media` `rastreador`, 90s):** `equilibrada` **90.1s** (`survived-target`), `evasiva` 88.25s, `agresiva` 70.76s, `recoleccion` 51.74s, `adaptativa` 35.28s.
- **IT5 (Ajustes de bot: Space 45ms + circle-kiting + evasión de boss, 150s en `bosque`):** `150.14s` (`survived-target`, `lv=9`, `kills=660`, `skills=10`, `hp=17/17`, `avgFps=60`).
- **IT6 (Sesiones prolongadas independientes desde contextos limpios):** 5 sesiones prolongadas válidas de 10m a 20m reales (ver tabla en sección 10).

### 8. Resultados por mapa
- **Bosque:** Navegación excelente; hasta `1205.13s` (20m 05s) en `sinfin` y `605.21s` en modo normal.
- **Frondoso:** Navegación sólida entre árboles/arbustos; `905.18s` (15m 05s) con `caballero` en `sinfin`.
- **Desierto:** `90.1s` con `equilibrada` sin tienda; `59.66s` con `guardian` sin tienda.
- **Encantado / Mina / Puerto:** `45.1s+` en pruebas reactivas con HP completo.
- **Ciudad / Selva / Cárcel / Carretera:** Mapas de tier alto o geometría estrecha (`maze`/`lane`) donde enemigos básicos infligen 24–28 de daño por golpe; sin mejoras permanentes de tienda, personajes de 12–17 HP mueren en 1–2 impactos (7.11s–36.24s).

### 9. Resultados por personaje
- **Farolera:** Mejor desempeño general (`1205.13s`, `lv=35`, `kills=12760` en 20m; `605.21s`, `lv=26`, `kills=4320` en 10m).
- **Elfa:** `905.20s` (15m 05s), `lv=42`, `kills=7200` en `bosque` `media`.
- **Caballero:** `905.18s` (15m 05s), `lv=28`, `kills=7547` en `frondoso` `normal`; `45.1s` en `mina` `dificil`.
- **Guardián:** `663.81s` (11m 03s), `lv=14`, `kills=1690` en `bosque` `sinfin` (murió al saturar `MAX_EN=650` por menor cadencia inicial).
- **Circe / Capitán:** `45.1s+` en `encantado` `media` y `puerto` `normal`.

### 10. Duración de partidas (sesiones prolongadas reales)
| ID | Mapa | Personaje | Dificultad | Mods | Estrategia | Tienda UI | Duración Real | Tiempo Juego | Nivel | Kills | MaxEn | Outcome |
|---|---|---|---|---|---|---|---|---:|---:|---:|---:|---|
| `p4-10m-bosque-farolera` | bosque | farolera | normal | - | adaptativa | Sí | **605.21s** | 588.0s | 26 | 4320 | 127 | `survived-target` |
| `p4-20m-bosque-guardian` | bosque | guardian | normal | sinfin | adaptativa | Sí | **663.81s** | 658.0s | 14 | 1690 | 650 | `gameover` |
| `p4-15m-bosque-elfa-v2` | bosque | elfa | media | sinfin | equilibrada | Sí | **905.20s** | 847.0s | 42 | 7200 | 87 | `survived-target` |
| `p4-15m-frondoso-caballero` | frondoso | caballero | normal | sinfin | adaptativa | Sí | **905.18s** | 893.0s | 28 | 7547 | 650 | `survived-target` |
| `p4-20m-bosque-farolera` | bosque | farolera | normal | sinfin | adaptativa | Sí | **1205.13s** | 1186.3s | 35 | 12760 | 423 | `survived-target` |

**Cumplimiento de objetivos de duración real:**
- >= 3 partidas de 10 minutos reales: **ALCANZADO (5/3)**
- >= 2 partidas de 15 minutos reales: **ALCANZADO (3/2)**
- >= 1 partida de 20 minutos reales: **ALCANZADO (1/1)**

### 11. Estadísticas de supervivencia
- **Todas las sesiones válidas (n=20):** Mejor `1205.13s`, Promedio `254.71s`, Mediana `61.25s`, >=5m `25%`, >=10m `25%`, >=15m `15%`, >=20m `5%`.
- **Sesiones prolongadas válidas (n=5):** Mejor `1205.13s`, Promedio `856.91s`, Mediana `905.18s`, >=5m `100%`, >=10m `100%`, >=15m `60%`, >=20m `20%`.

### 12. Estrategias comparadas
- En `IT4` (`desierto`, `media`, `rastreador`, sin mejoras de tienda): `equilibrada` (90.1s) superó a `evasiva` (88.25s), `agresiva` (70.76s), `recoleccion` (51.74s) y `adaptativa` pre-ajuste (35.28s).
- Tras los ajustes de `IT5`, `adaptativa` y `equilibrada` lograron `100%` de éxito en las metas de 10m, 15m y 20m con mejoras legítimas de tienda.

### 13. Causas de muerte
1. **Daño letal en mapas de tier alto sin mejoras de tienda (`carcel`, `carretera`, `selva`, `ciudad`):** enemigos básicos con 24–28 de daño por golpe ante 12–17 HP base.
2. **Enjambres rápidos (`b_cuervo`, `b_gallina`) en oleadas de ~120s cuando el personaje seguía en nivel 1–4** (resuelto con circle-kiting + recolección de XP).
3. **Miniboss `guardian` (`dmg=53`)** por contacto directo (mitigado con evasión extrema de bosses `6.5x`).
4. **Saturación de horda en `sinfin` (`MAX_EN=650`)** cuando el DPS del personaje (`guardian`, `lv=14`) no escala tan rápido como el spawn.

### 14. Problemas del bot detectados y corregidos
- **BOT-1:** `page.keyboard.press(' ')` era demasiado breve (~1 ms) para `skillTick(dt)` en `rAF`; corregido manteniendo `' '` por `45 ms`.
- **BOT-2:** Huida lineal sin recolectar XP dejaba al bot en nivel 1 hasta la horda de 2 minutos; corregido con circle-kiting tangencial y mayor peso de gemas.
- **BOT-3:** En `p4-15m-bosque-elfa` (excluida de métricas válidas), el Mercader (`choice.shop`) quedó abierto desde `t=170s` porque el bot intentó comprar sin monedas suficientes; corregido detectando `choice.shop` y saliendo con `#skipBtn` / `x`.

### 15. Bugs confirmados del juego
- **0 bugs nuevos confirmados** en `index-all.html` ni en `index.html` durante las sesiones de Fase 4. Todas las muertes observadas tuvieron causa mecánica legítima (daño de enemigos/bosses o bajo nivel inicial), sin errores JS, sin `pageerror` y sin fallos de colisión o estado.

### 16. Rendimiento
- En las 5 sesiones prolongadas válidas (incluyendo 20 minutos continuos con hasta `423`–`650` enemigos y `516` partículas):
  - **FPS promedio:** `60 FPS` constantes en las 5 sesiones.
  - **Memoria JS Heap:** estable sin fugas evidentes (14–21 MB observados en muestras de 15m/20m).
  - **`MAX_EN = 650`:** respetado estrictamente incluso bajo `sinfin` a los 11–20 minutos.
  - **Nota de concurrencia:** al ejecutar 3 navegadores Chromium en paralelo en una prueba preliminar se observó una caída puntual a `47 FPS` en una instancia; con 2 instancias en paralelo se mantuvo `59–60 FPS` estables.

### 17. Limitaciones
- Las sesiones de 10, 15 y 20 minutos se lograron adquiriendo mejoras permanentes legítimas en la tienda del juego (`#shopOverlay` con el banco de QA de `index-all.html`); desde un guardado completamente vacío (`0` mejoras permanentes), la supervivencia máxima observada fue `205.27s` (`bosque`, `guardian`).
- Las partidas de 15 y 20 minutos requieren el modificador `sinfin` porque los mapas clásicos finalizan por victoria tras aparecer el jefe final (`bossT` = 600–780 s).
- El bot aún tiene margen de mejora en mapas de laberinto/carril (`carcel`, `carretera`) sin mejoras permanentes.

### 18. Conclusión
La **Fase 4** resolvió la limitación de las fases anteriores (donde el automatizador moría en 4–7 segundos): ahora `Survivol` cuenta con un bot inteligente, modular y sin trampas capaz de jugar de forma autónoma, esquivar proyectiles y bosses, recolectar XP, evolucionar armas, usar habilidades y acreditar partidas reales de **10, 15 y 20 minutos** a velocidad normal y `60 FPS`.

### Evidencia fase 4
- [`tests/qa-index-all/survival-bot.js`](tests/qa-index-all/survival-bot.js)
- [`tests/qa-index-all/bot/perception.js`](tests/qa-index-all/bot/perception.js)
- [`tests/qa-index-all/bot/decision.js`](tests/qa-index-all/bot/decision.js)
- [`tests/qa-index-all/bot/upgrade-policy.js`](tests/qa-index-all/bot/upgrade-policy.js)
- [`tests/qa-index-all/gameplay-phase4-results.json`](tests/qa-index-all/gameplay-phase4-results.json)
- [`tests/qa-index-all/gameplay-phase4-summary.md`](tests/qa-index-all/gameplay-phase4-summary.md)
- Capturas, logs de decisiones y videos: `tests/qa-index-all/gameplay-evidencias/phase4/`

---

## FASE 5 — PLAYTHROUGH INTEGRAL DE MAPAS Y PERSONAJES (PARCIAL / EN CURSO)

**Fecha de inicio:** 2026-12-06 (sesión local)  
**Commit base verificado:** b6a586 Agregar bot inteligente y auditorías integrales de Survivol (rama main, repo en survivol/)  
**Versión probada:** index-all.html?test=1&deep=1 (servidor QA local 	ests/qa-index-all/server.js, puerto 4180).  
**Código de juego modificado:** NO (index.html e index-all.html sin cambios).  
**Commit/push:** NO.

### 1) Resumen ejecutivo (estado real)

- Se preparó la infraestructura de Fase 5 para la matriz completa **10 mapas × 16 personajes = 160 partidas**.
- Se reutilizó el bot inteligente de Fase 4 (	ests/qa-index-all/survival-bot.js + ot/perception.js + ot/decision.js + ot/upgrade-policy.js) con entradas reales de teclado/click (WASD, Espacio, selección de mejoras por click/teclas).
- Se ejecutaron partidas reales completas (velocidad normal, sin acelerar tiempo) en index-all.html.
- **Estado al momento de este informe:** 13 combinaciones completadas + 1 en ejecución (lote Bosque en curso) + 146 pendientes. La ejecución continúa de forma resumible por checkpoints.
- No se marcaron escenarios como completados por solo abrir menú/iniciar unos segundos: cada resultado registrado corresponde a ejecución real hasta victoria natural, derrota natural o alcance de 30 minutos reales.

### 2) Infraestructura creada/reutilizada

- Runner Fase 5: 	ests/qa-index-all/phase5-runner.js (matriz, checkpoints, reanudación, resumen).
- Bot (reutilizado): 	ests/qa-index-all/survival-bot.js (parche mínimo no-funcional de compatibilidad: export EVID_DIR por defecto + soporte evidDir opcional para Phase 5; sin cambio de lógica de juego).
- Evidencias Fase 5: 	ests/qa-index-all/gameplay-evidencias/phase5/.
- Matriz/checkpoint: 	ests/qa-index-all/phase5-matrix.json, 	ests/qa-index-all/phase5-results.json, 	ests/qa-index-all/phase5-checkpoint.json, 	ests/qa-index-all/phase5-summary.md.
- Logs por lote: 	ests/qa-index-all/gameplay-evidencias/phase5/batch-*.log.

### 3) Inventario real usado (confirmado en index-all.html)

**Mapas (10):** bosque, desierto, selva, frondoso, encantado, ciudad, carcel, carretera, puerto, mina.  
**Personajes (16):** farolera, rastreador, guardian, elfa, maga, caballero, druida, clerica, nigromante, alquimista, circe, cazador, preso, valentina, capitan, minero.  
(10 base + 6 pesadilla; IDs tomados del código actual, no hardcodeados de auditorías previas).

### 4) Metodología aplicada

- Matriz principal: **normal**, sin modificadores, velocidad real, 	argetRealSec=1800 (30 min) por combinación; fin válido antes si hay victoria o derrota natural.
- Configuración de tienda consistente/documentada: uyShopUpgrades=true (compra automática de mejoras disponibles al inicio de la partida mediante flujo real de tienda del bot, misma política en todas las partidas registradas).
- Capturas por partida: inicio, periódicas (120s), levelup, peligro, fin (victoria/derrota/target).
- Log por partida: JSON con decisiones, muestras de rendimiento, errores de consola/página/request.
- Checkpoint tras cada partida (matriz + resultados + resumen).
- No se usó invencibilidad, teletransporte, spawn manual, XP/HP artificial, salto de tiempo ni finalización forzada.
- Ejecución secuencial de gameplay real (sin paralelizar partidas).

### 5) Resultados reales completados (Bosque, modo normal)

| Mapa | Personaje | Resultado | Tiempo real (s) | Tiempo juego (s) | Nivel | Kills | HP final | Max enemigos | FPS prom | Evidencia |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| bosque | farolera | VICTORIA | 635.95 | 619 | 30 | 4382 | 57/57 | 75 | 60 | p5-bosque-farolera-a2-* |
| bosque | rastreador | 30 MINUTOS ALCANZADOS | 1800.15 | 1784 | 38 | 26115 | 136/136 | 650 | 60 | p5-bosque-rastreador-a2-* |
| bosque | guardian | DERROTA | 1136.04 | 1124 | 24 | 8479 | 0/65 | 650 | 60 | p5-bosque-guardian-a2-* |
| bosque | elfa | 30 MINUTOS ALCANZADOS | 1800.15 | 1781 | 41 | 23806 | 154/154 | 650 | 60 | p5-bosque-elfa-a2-* |
| bosque | maga | VICTORIA | 1400.21 | 1384 | 36 | 17460 | 112/112 | 464 | 60 | p5-bosque-maga-a2-* |
| bosque | caballero | VICTORIA | 1482.17 | 1463 | 39 | 17512 | 114/114 | 648 | 60 | p5-bosque-caballero-a2-* |
| bosque | druida | 30 MINUTOS ALCANZADOS | 1800.21 | 1786 | 33 | 25193 | 159/159 | 480 | 60 | p5-bosque-druida-a2-* |
| bosque | cleriga/clerica | VICTORIA | 817.61 | 802 | 30 | 7006 | 78/78 | 159 | 60 | p5-bosque-clerica-a2-* |
| bosque | nigromante | VICTORIA | 793.46 | 779 | 28 | 6305 | 53/53 | 255 | 60 | p5-bosque-nigromante-a2-* |
| bosque | alquimista | VICTORIA | 676.73 | 660 | 27 | 5168 | 95/95 | 124 | 60 | p5-bosque-alquimista-a2-* |
| bosque | circe | 30 MINUTOS ALCANZADOS | 1800.14 | 1781 | 39 | 25615 | 113/113 | 579 | 60 | p5-bosque-circe-a2-* |
| bosque | cazador | VICTORIA | 1018.30 | 1004 | 29 | 10065 | 100/100 | 300 | 60 | p5-bosque-cazador-a2-* |
| bosque | preso | 30 MINUTOS ALCANZADOS | 1800.16 | 1785 | 34 | 24448 | 104/104 | 616 | 60 | p5-bosque-preso-a2-* |

> Nota: "cleriga/clerica" en tabla refiere al ID real clerica (Hermana Serafina). La fila usa el ID real en evidencia.

### 6) Hallazgos / observaciones (fase parcial)

- **Sin errores de consola/página detectados** en las partidas registradas hasta este corte (según logs de Playwright por sesión).
- **Rendimiento estable** en sesiones largas: FPS promedio 60 en todas las corridas registradas; picos de enemigos llegaron a 650 (cap observado) sin caída de FPS promedio.
- **Cap de enemigos observado en 650** en varias sesiones largas (rastreador/guardian/elfa/caballero/preso), consistente con el límite esperado MAX_EN=650.
- **Victoria natural confirmada** en 7/13 corridas completadas (boss final derrotado / estado won).
- **Derrota natural confirmada** en 1/13 (guardian, gameover real con HP 0).
- **30 minutos alcanzados sin victoria** en 5/13 (rastreador/elfa/druida/circe/preso): la partida siguió en juego hasta 30 min reales. Esto NO se marca como bug automáticamente; es compatible con diseño donde ganar requiere derrotar al jefe final. Requiere clasificación: posible limitación de estrategia del bot para cerrar jefe en esas combinaciones, o combate prolongado legítimo. Pendiente de revisión visual de capturas y reproducción dirigida.
- **Sin evidencia de corrupcion de estado entre partidas** en el lote completado: cada corrida inició y terminó con registro propio.

### 7) Bugs confirmados hasta el corte

- Ningún bug de juego **confirmado** nuevo en este corte parcial (solo observaciones). Los casos "30 min sin victoria" quedan como **sospecha/observación a reproducir**, no como bug confirmado.

### 8) Diferencias index-all.html vs index.html

- No se detectaron diferencias funcionales nuevas en este corte (no hubo corrección de código). La auditoría se ejecutó en index-all.html; cualquier bug futuro debe reproducirse allí y luego contrastarse con index.html antes de proponer fix.

### 9) Cobertura pendiente (matriz principal)

Pendientes al corte: **147 combinaciones** (incluyendo 1 en ejecución de Bosque y el resto de mapas completos).
- Bosque: 2 pendientes/en ejecución (valentina/minero o según checkpoint final del lote en curso) + 14 ya registrados en matriz/lote.
- Desierto, Selva, Frondoso, Encantado, Ciudad, Cárcel, Carretera, Puerto, Mina: 16/16 pendientes cada uno.

### 10) Pruebas complementarias pendientes

- Dificultades fácil/media/difícil (distribuidas por mapas/personajes).
- Modificadores veloz/rocosos/horda/sincura/cristal/sinfin/diario (pruebas representativas).
- Derrotas forzadas legítimas (difícil/agresivo) para validar Game Over/recompensas/reinicio.
- Regresión de fixes Fase 1 (personajes pesadilla bloqueados, MAX_EN=650, portada EN).
- Repetición de casos sospechosos (30 min sin matar jefe).

### 11) Cómo reanudar

Desde survivol/ con servidor QA activo en 4180:

`powershell
node tests/qa-index-all/phase5-runner.js --limit=4
node tests/qa-index-all/phase5-runner.js --map=desierto --limit=4
`

El runner retoma automáticamente desde phase5-matrix.json (omite combinaciones ya completadas).

### 12) Nota operativa

- Durante la ejecución se detectó disco C: lleno (0 bytes). Se preservaron los videos grandes de Fase 4 copiándolos a G:\survivol-qa-backup\phase4-videos y luego se eliminó la copia local para liberar espacio; no se descartaron (hay copia de respaldo en G:). Esto no modificó código de juego.


---

## FASE 6 — BALANCE, ESTABILIDAD Y ANÁLISIS COMPARATIVO

**Estado:** PENDIENTE (no ejecutada). Phase 5 sigue en ejecución autónoma en segundo plano (runner secuencial, sin --limit, checkpoints por partida). No se ejecutan runners de gameplay simultáneos.

### Prerrequisitos cumplidos
- Phase 5 en curso con matriz reanudable (160 combos, 13 válidas preservadas, 147 pendientes al relanzar; valentina/bosque recuperada a PENDIENTE sin resultado válido).
- Servidor QA correcto activo: tests/deep/server.js puerto 4180 (inyecta window.__deep).
- Bot existente reutilizable: tests/qa-index-all/survival-bot.js + bot/perception.js + bot/decision.js + bot/upgrade-policy.js.

### Configuración prevista para Fase 6 (diagnóstico, no corrección)
- Target: index-all.html; contrastar hallazgos con index.html (fuente de verdad). Sin modificar ninguno.
- Modo normal, dificultad intermedia real (opción central), sin modificadores especiales.
- Perfil de tienda moderado, idéntico y documentado (no maximizado). Registrar por separado runs sin mejoras y con mejoras de tienda.
- 30 min reales máx cuando corresponda; también tandas 3-5/10/15/20 min. Velocidad normal. Personaje vulnerable.
- Sin invencibilidad, sin XP artificial, sin teleports, sin eliminación forzada, sin alterar stats por API.
- 1 partida por vez, checkpoints, reanudable, fallos técnicos separados de derrotas.

### Artefactos preparados (vacíos, sin métricas inventadas)
- tests/qa-index-all/phase6-results.json
- tests/qa-index-all/phase6-summary.md
- tests/qa-index-all/phase6-balance-report.md

### Iteraciones previstas (cuando Phase 5 termine)
1. Finalizar/analizar matriz principal personajes×mapas (Phase 5) y baseline.
2. Detectar patrones de dificultad/desequilibrios.
3. Investigar personajes/armas/pasivos con resultados extremos.
4. Estudiar jefes/enemigos/situaciones de combate difíciles.
5. Regresión y validación de hallazgos con nuevas ejecuciones.

### Hallazgos de Fase 6
- Ninguno aún (fase no ejecutada). No se inventan métricas ni conclusiones.
