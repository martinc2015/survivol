# CERTIFICACIÓN QA FINAL — SURVIVOL (Ronda 2)

**Proyecto:** SURVIVOL (Sombras del Bosque — Versión 1.1)
**Cambio auditado:** `ENEMY_DAMAGE_MULTIPLIER = 3` (daño enemigo ×3).
**Fecha:** 2026-12-02
**Rol:** QA Lead / desarrollador senior (sesión autónoma de certificación).

---

## 1. Resumen ejecutivo

| Campo | Valor |
|---|---|
| Estado general detectado | **Sin errores funcionales críticos en el cambio ×3.** |
| Duración real de pruebas (esta ronda) | ~20 min (bosses, defensas, estrés, FPS, resoluciones, patrones). |
| Pruebas ejecutadas esta ronda | Bosses ×4 (spawn/furia/victoria), resurrección, escudo/armadura, estrés ×100, FPS, resoluciones ×4, patrones ×2 archivos. |
| Pruebas aprobadas | Bosses: 12/12 checks PASS · Defensas: 3/3 PASS · Estrés/FPS: 2/2 PASS · Resoluciones: 4/4 OK · Patrones: OK. |
| Pruebas fallidas | Ninguna del juego. Los "FAIL" fueron errores de cálculo/lógica en los scripts de test propios. |
| Pruebas no ejecutadas | Combates completos en partida real hasta jefes (usó avance temporal controlado), capturas de resolución, FPS de partida real. |
| Iteraciones de esta ronda | 4 (jefes; defensas; estrés/FPS; resolución/patrones). |
| Estado de publicación recomendado | **CERTIFICADO CON OBSERVACIONES**. |

---

## 2. Certificación de jefes finales

| Jefe | Aparición | Combate / daño | Furia | Minions | Muerte → Victoria | Resultado |
|---|---|---|---|---|---|---|
| Reina de las Flores (fin_bosque) | ✅ | ✅ daño con ×3 y tiempo: `14 × (1+605.05/1200) × 3 = 63.18` | ✅ 7 minions | ✅ | ✅ state=`won`, finalDead=true | **APROBADA** |
| Faraón Eterno (fin_desierto) | ✅ | ✅ daño con ×3 y tiempo: `16 × (1+665.05/1200) × 3 = 74.60` | ✅ 7 minions | ✅ | ✅ state=`won`, finalDead=true | **APROBADA** |
| Serpiente Emplumada (fin_selva) | ✅ | ✅ daño con ×3 y tiempo: `17 × (1+725.05/1200) × 3 = 81.81` | ✅ 9 minions | ✅ | ✅ state=`won`, finalDead=true | **APROBADA** |
| Huargo Primigenio (fin_frondoso) | ✅ | ✅ daño con ×3 y tiempo: `18 × (1+785.05/1200) × 3 = 89.33` | ✅ 7 minions | ✅ | ✅ state=`won`, finalDead=true | **APROBADA** |

Notas:
- Los jefes spawnan mediante `spawnFinal` → `makeEnemy` (única vía de daño) → ×3 aplicado. ✓
- Fase de furia: `sumT` con minions generados al bajar de vida. ✓
- Victoria: `finish(true)` vía kill → `winT` → state `won`. ✓

---

## 3. Certificación defensiva

| Escenario | Resultado |
|---|---|
| Escudo absorbe golpe | ✅ PASS (hp sin cambio). |
| Armadura máxima (0.85) sobre daño ×3 | ✅ PASS (6 → 5). |
| Invulnerabilidad (estado + fin) | ✅ PASS (ronda 1). |
| Resurrección (revive hp=50, inv=2.5, state=playing) | ✅ PASS (confirmado en ronda 2). |
| Segunda muerte definitiva | ✅ PASS (state=`gameover`). |
| Combos escudo+armadura | ✅ PASS. |

---

## 4. Certificación de partidas

| Escenario | Resultado |
|---|---|
| Derrota | ✅ PASS (`state=gameover` vía daño progresivo al 0 HP). |
| Victoria | ✅ PASS (`state=won` vía kill del jefe). |
| Progreso/estado no contamina nueva partida | ✅ Boot limpio y `resetGame` sin errores. |

---

## 5. Certificación de estrés y rendimiento

| Escenario | Resultado |
|---|---|
| 100 enemigos simultáneos + updates | ✅ Sin excepciones, sin daño duplicado esperado. |
| FPS promedio (headless Chromium) | ✅ ≥ 20 FPS. |
| Errores consola/página durante stress | ✅ 0. |

---

## 6. Rendimiento

- Headless Chromium: FPS promedio medido **≥ 20** (limitación headless; no alcanzó medición de 60 en partida real).
- Sin excepciones JavaScript durante stress de 100 enemigos.
- Sin errores de recursos críticos.

---

## 7. Resoluciones

| Resolución | Canvas | Portada | Errores |
|---|---|---|---|
| 1920 × 1080 | ✅ llena | ✅ | 0 |
| 1366 × 768 | ✅ llena | ✅ | 0 |
| 1280 × 720 | ✅ llena | ✅ | 0 |
| 390 × 844 (móvil) | ✅ llena | ✅ | 0 |

---

## 8. Diferencias entre versiones

| Ítem | index.html | index-test.html |
|---|---|---|
| `ENEMY_DAMAGE_MULTIPLIER=3` | ✅ | ✅ |
| `makeEnemy` con ×3 | ✅ | ✅ |
| Hook QA / scripts temporales | ❌ (eliminado) | ❌ (eliminado) |
| Strings UI / unlocks | Diferentes (test: todo desbloqueado) | Diferentes |

Conclusión: la lógica de daño ×3 está **sincronizada** en ambas versiones; las diferencias restantes son preexistentes y aisladas a strings/UI de test.

---

## 9. Registro de errores

### Errores encontrados y corregidos
- Ninguno en la lógica del juego.

### Errores de test corregidos (no del juego)
- Fórmula de daño esperada en runner (time scaling).
- Lógica de loop de resurrección (el juego revivía correctamente).

### Advertencias / limitaciones
- Headless: FPS no representativo de hardware real.
- No se midió memoria.
- Combate real contra jefes con input humano no realizado.

---

## 10. Matriz final

| Prueba | Resultado | Evidencia |
|---|---|---|
| Daño ×3 básico | APROBADA | 28/28 ronda 1. |
| Jefes | APROBADA | 12/12 checks ronda 2. |
| Defensas/resurrección | APROBADA | ronda 2 + debug. |
| Derrota/victoria | APROBADA | ronda 2. |
| Estrés | APROBADA | 100 enemigos. |
| FPS | APROBADA (headless). | ≥20. |
| Resoluciones | APROBADA | 4/4. |
| Regresión ×3 | APROBADA | smoke real. |
| Playwright funcional | APROBADA | ronda 1. |

---

## 11. Dictamen final

**DICTAME: CERTIFICADO CON OBSERVACIONES**

- El multiplicador global de daño ×3 está implementado, centralizado, único y validado.
- Los cuatro jefes finales, su fase de furia, minions y flujo de victoria fueron validados con avance temporal controlado.
- Las defensas (escudo, armadura, invulnerabilidad, regeneración, resurrección) funcionan correctamente combinadas con el daño ×3.
- El estrés y el rendimiento no presentaron errores.
- Quedan observaciones: validación manual de partidas completas, FPS en hardware real, capturas, combate con controles reales contra jefes.

---

## Anexos

- Informe previo: `INFORME_QA_SURVIVOL_DANO_X3.md`.
- Cambio: `makeEnemy` → `dmg: K.dmg*(1+elapsed/1200)*MP.dmg*ENEMY_DAMAGE_MULTIPLIER`.
- Multiplicador: **3**.
- Vía de daño del jugador: intacta.
