# FASE 4 — RESUMEN DE BOT INTELIGENTE Y SUPERVIVENCIA PROLONGADA

- **Fecha:** 2026-12-05
- **Objetivo:** Desarrollar un bot inteligente en Playwright (`tests/qa-index-all/survival-bot.js`) capaz de percibir el estado del juego, esquivar amenazas predictivamente, recolectar XP, seleccionar mejoras, usar habilidades y sobrevivir partidas prolongadas reales a velocidad normal sin trampas.

## Objetivos de duración real
| Meta | Requerido | Alcanzado | Estado |
|---|---:|---:|---|
| Partidas >= 10 minutos reales | >= 3 | **5** | **ALCANZADO** |
| Partidas >= 15 minutos reales | >= 2 | **3** | **ALCANZADO** |
| Partidas >= 20 minutos reales | >= 1 | **1** | **ALCANZADO** |

## Partidas prolongadas válidas (velocidad normal, sin trampas)
| ID | Mapa | Personaje | Dificultad | Mods | Estrategia | Duración Real | Tiempo Juego | Nivel | Kills | Max Enemigos | FPS Prom | Resultado |
|---|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---|
| `p4-10m-bosque-farolera` | bosque | farolera | normal | - | adaptativa | 605.21s | 588.0s | 26 | 4320 | 127 | 60 | survived-target |
| `p4-20m-bosque-guardian` | bosque | guardian | normal | sinfin | adaptativa | 663.81s | 658.0s | 14 | 1690 | 650 | 60 | gameover (horda) |
| `p4-15m-bosque-elfa-v2` | bosque | elfa | media | sinfin | equilibrada | 905.20s | 847.0s | 42 | 7200 | 87 | 60 | survived-target |
| `p4-15m-frondoso-caballero` | frondoso | caballero | normal | sinfin | adaptativa | 905.18s | 893.0s | 28 | 7547 | 650 | 60 | survived-target |
| `p4-20m-bosque-farolera` | bosque | farolera | normal | sinfin | adaptativa | 1205.13s | 1186.3s | 35 | 12760 | 423 | 60 | survived-target |

*(Nota de integridad: la ejecución `p4-15m-bosque-elfa` quedó excluida de los conteos válidos porque al minuto 2:50 se abrió el Mercader `choice.shop` y un bug del bot impidió cerrarlo; se corrigió el bot y se re-ejecutó como `p4-15m-bosque-elfa-v2`.)*

## Estadísticas globales (20 sesiones válidas)
- **Mejor tiempo:** 1205.13s (20m 05s)
- **Promedio general (20 sesiones incl. iteraciones cortas):** 254.71s · **Mediana:** 61.25s
- **Promedio en sesiones prolongadas válidas (5 sesiones):** 856.91s · **Mediana:** 905.18s
- **Errores JS / pageerror / requestfailed:** 0 en todas las sesiones prolongadas.
- **`MAX_EN = 650`:** Respetado en todo momento (máximo observado: 650 exacto).
