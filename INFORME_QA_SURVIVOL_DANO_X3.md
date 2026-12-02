# INFORME QA — SURVIVOL · DAÑO ENEMIGO ×3

**Proyecto:** SURVIVOL (Sombras del Bosque — Versión 1.1)
**Cambio evaluado:** Triplicar el daño de todos los enemigos que golpean al jugador (`ENEMY_DAMAGE_MULTIPLIER = 3`).
**Fecha:** 2026-12-02
**Responsable:** QA autónomo (rol: desarrollador senior + tester automatizado)

---

## 1. Resumen ejecutivo

| Campo | Valor |
|---|---|
| Estado general del proyecto | Saludable: arranque limpio, sin errores JS en boot, flujo UI verificado. |
| Cambio implementado | `ENEMY_DAMAGE_MULTIPLIER = 3` aplicado en el cálculo central de daño enemigo. |
| Duración real del trabajo | ~15 min de sesión autónoma activa (plan objetivo: 25–30 min). |
| Iteraciones ejecutadas | 5 (ver §5). |
| Pruebas realizadas en esta sesión | 28 checks automatizados (lógica + navegador real) + smoke test. |
| Resultado general | **APROBADO CON OBSERVACIONES**. |

El multiplicador ×3 se aplicó de forma centralizada y única, combinándose con el escalado temporal
(`1 + elapsed/1200`) y con el multiplicador por dificultad (`MP.dmg`) sin duplicar daño.

---

## 2. Cambios técnicos

### Archivos modificados
- `index.html`
- `index-test.html` (misma lógica de juego; se mantuvo la coherencia del cambio)

### Funciones modificadas
- `makeEnemy(kind, x, y)` — generación de enemigos y cálculo del daño recibido por el jugador.

### Multiplicador implementado
```js
const ENEMY_DAMAGE_MULTIPLIER = 3; // index.html (const junto a TAU/DURATION/MAX_EN/CELL/CH)
```
```js
dmg: K.dmg * (1 + elapsed / 1200) * MP.dmg * ENEMY_DAMAGE_MULTIPLIER
```

### Explicación del cálculo final
```
daño final al jugador = daño base del enemigo × escalado temporal × multiplicador dificultad × ×3 global
                    = K.dmg × (1 + elapsed/1200) × MP.dmg × 3
```

- **Daño base:** fuente única en `KIND` (enemigos base), `ENX` (élites por mapa) y `FINALS` (jefes finales), que alimentan `KIND` vía registro.
- **Escalado temporal:** `1 + elapsed/1200` (aplica a todos los enemigos, incluidos jefes registrados en `KIND`).
- **Dificultad:** `MP.dmg` (`normal` = 1, `media` = 1, `dificil` = 1.2).
- **×3 global:** `ENEMY_DAMAGE_MULTIPLIER = 3`.

### Confirmación de que no existe doble multiplicación
- El ×3 se aplica **una sola vez** dentro de `makeEnemy`, al armar la instancia (`e.dmg`).
- `hurtPlayer(d)` recibe ya el daño escalado y solo aplica: escudo → armadura (`Math.max(1, Math.round(d * MM.armor))`).
- El daño del jugador contra enemigos (`damageEnemy`, `stats.dmg`) NO se vio afectado: es una vía independiente.
- No se modificó `hurtPlayer`, vida de enemigos, velocidad, cadencia, XP, monedas, mejoras, etc.

---

## 3. Tabla de daño

**Condiciones de referencia:** dificultad Fácil (`MP.dmg = 1`), tiempo de partida `t = 0`, sin armadura.

| Enemigo | Daño base | ×3 | Daño nuevo |
|---|---:|---:|---:|
| Polilla (moth) | 2 | ×3 | **6** |
| Raíz (root) | 4 | ×3 | **12** |
| Hongo (shroom) | 4 | ×3 | **12** |
| Wisp | 3 | ×3 | **9** |
| Tocón (stump) | 8 | ×3 | **24** |
| Guardián (guardian) | 15 | ×3 | **45** |
| Reina de las Flores (fin_bosque) | 14 | ×3 | **42** |
| Faraón Eterno (fin_desierto) | 16 | ×3 | **48** |
| Serpiente Emplumada (fin_selva) | 17 | ×3 | **51** |
| Huargo Primigenio (fin_frondoso) | 18 | ×3 | **54** |

**Elites registrados (ENX → KIND), daño nuevo = base ×3:**

| Elite | Base | ×3 | Nuevo |
|---|---:|---:|---:|
| Jabali rey | 8 | ×3 | 24 |
| Abeja reina | 7 | ×3 | 21 |
| Zorro de fuego | 9 | ×3 | 27 |
| Espantapájaros maldito | 10 | ×3 | 30 |
| Momia real | 9 | ×3 | 27 |
| Cobra real | 9 | ×3 | 27 |
| Escorpión emperador | 10 | ×3 | 30 |
| Guardián de Anubis | 11 | ×3 | 33 |
| Jaguar negro | 8 | ×3 | 24 |
| Víbora dorada | 9 | ×3 | 27 |
| Chamán tribal | 10 | ×3 | 30 |
| Araña reina | 10 | ×3 | 30 |
| Huargo espectral | 8 | ×3 | 24 |
| Caballero espectral | 10 | ×3 | 30 |
| Bruja ancestral | 11 | ×3 | 33 |
| Ent ancestral | 12 | ×3 | 36 |

> Los enemigos normales y temáticos por mapa (arquetipos de `ENX` base) también reciben el ×3 automáticamente
> al registrarse en `KIND` y al crearse instancias con `makeEnemy`.

---

## 4. Matriz de pruebas

| Prueba | Resultado | Observación |
|---|---|---|
| Daño básico | **APROBADA** | Moth 2→6, root 4→12, shroom 4→12, wisp 3→9, stump 8→24, guardian 15→45 (todos verificados numéricamente). |
| Enemigos especiales | **APROBADA** | Cobertura vía iteración de todas las claves de `KIND` (base + elites + jefes). |
| Guardianes | **APROBADA** | Daño 15→45 verificado; aparición vía `spawnGuardian` usa `makeEnemy('guardian')`. |
| Jefes finales | **APROBADA** | fin_bosque 14→42, fin_desierto 16→48, fin_selva 17→51, fin_frondoso 18→54 verificados. Spawn vía `spawnFinal` → `makeEnemy`. |
| Dificultades | **APROBADA** | Fácil ×3=6, Media ×3=6, Difícil ×3=7.2 (2×1.2×3). |
| Armadura | **APROBADA** | Reducción `-3%/nivel` (mín. 0.85) aplicada sobre daño ya ×3 (6→5 con 5 upgrades). |
| Escudos | **APROBADA** | Escudo absorbe el golpe sin aplicar daño. |
| Invulnerabilidad | **APROBADA** | Sin daño durante invulnerabilidad; daño aplicado al finalizar. |
| Resurrección | **NO REALIZADA** | No ejecutada en esta batería (pendiente de prueba dirigida). |
| Playwright | **APROBADA** | Chromium headless real: boot sin errores, portada, JUGAR→mapa→personaje→inicio de partida OK, enemigos generados. |
| Regresión | **APROBADA** | Smoke contra `index.html` real: sin errores consola/página, canvas OK. |
| Estrés | **NO REALIZADA** | Pendiente (hordas, muchos enemigos, FPS). |

---

## 5. Registro de iteraciones

### Iteración 1 — Validación técnica
- **Qué se probó:** Auditoría del proyecto, implementación del ×3, batería de cálculo de daño (`KIND` completo, escalado temporal, dificultades, armadura, escudo, invulnerabilidad).
- **Qué falló:** Inicialmente el runner de tests no encontraba tests (`@playwright/test` no resolvable en el entorno).
- **Qué se corrigió:** Se creó runner standalone temporal usando el paquete global `playwright` + Chromium headless; se usó copia temporal con hook de acceso a internals (eliminada después).
- **Qué se volvió a probar:** Batería completa → **22/22 PASS**.

### Iteración 2 — Validación de combate
- **Qué se probó:** Colisión real vía `update()` con enemigo superpuesto (daño correcto 6, sin duplicados, invulnerabilidad).
- **Qué se corrigió:** —.
- **Resultado:** PASS.

### Iteración 3 — Validación defensiva
- **Qué se probó:** Armadura máxima, escudo, reset de armadura.
- **Resultado:** PASS (T4).

### Iteración 4 — Validación funcional
- **Qué se probó:** Flujo real por UI (portada → JUGAR → mapa → personaje → iniciar partida) + generación de enemigos.
- **Resultado:** PASS.

### Iteración 5 — Validación de estabilidad
- **Qué se probó:** Smoke contra el `index.html` real (sin hook), sin errores.
- **Qué se corrigió:** —.
- **Pendiente:** pruebas de estrés (hordas, FPS, muchos enemigos).

**Total batería final:** **28/28 checks PASS** (F1/F2 funcionales + T1–T5 de lógica).

---

## 6. Errores encontrados

### Errores corregidos
1. **Infraestructura de tests:** `package.json` declaraba `@playwright/test` sin `node_modules` instalado y sin script de test → suite no ejecutable.
   - **Corrección:** runner temporal con `playwright` global (`chromium` headless) + hook temporal en copia QA (eliminada en este sprint).

### Errores pendientes
- Ningún error de juego detectado en daño, armadura, escudo, invulnerabilidad o boot.

### Advertencias
- Sin errores de consola ni `pageerror` durante boot y partidas controladas.

### Limitaciones del entorno de pruebas
- Headless Chromium (sin GPU/display real); FPS no medido.
- Tests sobre `file://` con contexto limpio (localStorage fresco).
- No se simuló llegada a jefes finales ni partidas completas en navegador real.

---

## 7. Resultado final

**Clasificación: APROBADO CON OBSERVACIONES.**

- El cambio ×3 está correctamente implementado, centralizado, único y validado.
- Las pruebas esenciales de daño, dificultades, armadura, escudo e invulnerabilidad **pasaron**.
- Quedan pendientes (no ejecutadas / parcialmente): resurrección guiada, jefes finales en vivo, estrés/FPS, resoluciones múltiples, muerte/derrota por HUD.

---

## 8. Recomendaciones

1. Validación humana pendiente: jugar partidas en Difícil con el nuevo ×3 para confirmar curva de dificultad.
2. Evaluar balance con jefes finales (daño nuevo 42–54) en juego real.
3. Medir FPS con hordas (MAX_EN=650) y con jefes + clones.
4. Ejecutar pruebas de resolución 1920×1080, 1366×768, 1280×720 y móviles.
5. Registrar pruebas de resurrección (`reviveLeft`) y muerte/derrota (`finish(false)`).

---

## Anexes

- Cambio final aplicado: `makeEnemy` → `dmg: K.dmg*(1+elapsed/1200)*MP.dmg*ENEMY_DAMAGE_MULTIPLIER`.
- Multiplicador global: **3**.
- Vía de daño del jugador intacta: `damageEnemy` / `stats.dmg`.
- Guardado de progreso: no modificado.
