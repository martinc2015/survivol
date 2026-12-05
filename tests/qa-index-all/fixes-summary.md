# Fixes Summary ? index-all.html

- Fecha: 2026-12-05T14:00:45.551Z
- Objetivo: `index-all.html` (solo este archivo de juego)
- Resultado final: **PASS** (3 corridas completas consecutivas en verde)

## Ciclos

| Ciclo | Total | PASS | FAIL | Bugs | Duraci?n | Resultado |
|---:|---:|---:|---:|---:|---:|---|
| 1 | 230 | 228 | 2 | 0 | 98.0s | FALLOS (tests) |
| 2 | 230 | 230 | 0 | 0 | 101.2s | OK |
| 3 | 230 | 230 | 0 | 0 | 101.4s | OK |
| 4 | 230 | 230 | 0 | 0 | 101.2s | OK |

## Fallos del ciclo 1 (corregidos en tests)
- `FIX-CHAR-03`: el test usaba `player.weapons[0]` pero la estructura real es `gear.w[0].id`. Corregido el test.
- `FIX-COVER-01`: el test usaba `page.evaluate` llamando funciones internas del IIFE y adem?s el harness limpiaba localStorage en cada reload; se reescribi? con `__deep.run` y contexto aislado sin init-script de limpieza.
- `FIX-CHAR-04`: mismo problema de scope/clearStorage; se reescribi? con contexto limpio que simula meta vieja (10 chars) y confirma que el boot re-fuerza los 16.

No se detectaron bugs de juego en los ciclos; los 2 fallos iniciales fueron de los tests nuevos.

## M?tricas (ciclo 4)
- frame 60 Hz: 5.49 ms (presupuesto 16.67 ms)
- frame 120 Hz: 5.10 ms (presupuesto 8.33 ms)
- frame 180 Hz: 5.10 ms (presupuesto 5.56 ms)

## Evidencia
- Capturas: `tests/qa-index-all/evidencias/`
- Resultados: `tests/qa-index-all/fixes-results-cycle1..4.json`
- Logs: `tests/qa-index-all/fixes-cycle1..4.log`
- Repro antes/despu?s: `tests/qa-index-all/evidencias/repro-before.json`, `repro-after.json`
