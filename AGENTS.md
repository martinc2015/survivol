# AGENTS.md — Survivol

## Identidad Git y publicación de Survivol

- Los commits de Tincho usan su cuenta GitHub `TinchoGarcia`.
- Autor y committer: `Tincho García` / `106358263+TinchoGarcia@users.noreply.github.com`.
- No usar Grok, Cursor ni ningún agente como autor, committer ni coautor. Si el mensaje trae `Co-authored-by` o `Signed-off-by` de Cursor o Grok, quitarlo antes de publicar.
- Antes de realizar un commit, verificar `git config --local user.name` y `git config --local user.email`.
- La rama principal de publicación es `main`. El destino habitual es `origin/main`.
- No modificar la configuración Git global.
- No incluir archivos temporales, probes ni resultados de auditoría en commits.
- Siempre verificar el diff y los archivos staged antes de publicar.
- La portada (`index.html` y `index-all.html`) muestra `VER`, la fecha de publicación en hora de Argentina y el nombre de la persona que commitea. Lo graba `node tools/stamp-cover.js` antes de cada commit. Si el autor configurado es Grok o Cursor, usa el último autor humano del historial. El hook local `pre-commit` lo ejecuta solo.

### Configuración local aplicada (solo este repo)

- Identidad: `Tincho García` / `106358263+TinchoGarcia@users.noreply.github.com` (noreply de la cuenta `TinchoGarcia`, id `106358263`).
- Remote `origin`: `https://github.com/martinc2015/survivol.git`.
- No se modifica la configuración global de Git.

### Verificación rápida antes de publicar

```powershell
git config --local user.name
git config --local user.email
git remote -v
```

Resultado esperado: `Tincho García` y `106358263+TinchoGarcia@users.noreply.github.com`.

## Ejecución y Pruebas de SURVIVOL

### 1. Entorno obligatorio de pruebas
- Utilizar Playwright para todas las pruebas visuales y funcionales.
- Utilizar Chromium como navegador predeterminado.
- Ejecutar siempre en modo HEADLESS, completamente en segundo plano.
- No abrir ventanas visibles del navegador.
- No lanzar el juego directamente en el escritorio.
- No utilizar el navegador habitual del usuario para realizar pruebas.
- No ejecutar el juego de forma interactiva en la sesión de Windows del usuario.

### 2. Prioridad: no utilizar la PC del usuario
- Priorizar un entorno aislado, remoto o contenedor independiente para ejecutar Playwright y Chromium.
- No utilizar procesos locales de Windows para ejecutar el juego cuando exista una alternativa aislada disponible.
- No confundir headless con ejecución remota: un Chromium headless ejecutado localmente sigue utilizando la PC del usuario.
- Si no existe un entorno aislado disponible, informar esta limitación y utilizar la ejecución local únicamente cuando sea necesaria.

### 3. Protección de sonido
Si por alguna razón resulta necesario ejecutar pruebas en la PC local:
- Desactivar completamente el audio de Chromium.
- Iniciar Chromium con la opción `--mute-audio`.
- No permitir que el juego reproduzca música, efectos ni sonidos durante las pruebas.
- No modificar el volumen general de Windows.
- No modificar dispositivos de audio ni configuraciones globales del sistema operativo.

### 4. Configuración Playwright
Mantener como configuración predeterminada:
- `browserName: 'chromium'`.
- `headless: true`.
- Audio silenciado explícitamente.
- Sin ventanas visibles.
- Sin reproducción de audio.

Las configuraciones individuales de tests no pueden anular estas restricciones.

### 5. Aplicación permanente
Estas reglas deben respetarse en:
- Auditorías.
- Tests funcionales.
- Tests de regresión.
- Pruebas de gameplay.
- Bots de supervivencia.
- Tests de rendimiento.
- Capturas y validaciones visuales.
- Cualquier futura ejecución del juego.

### 6. Reglas permanentes de ejecución y pruebas

**Siempre utilizar Playwright + Chromium para las pruebas.**
- Ejecutar en modo headless, sin ventanas visibles.
- Priorizar un entorno aislado que no utilice la PC del usuario.
- Si es necesario utilizar la PC, ejecutar Chromium en segundo plano con `--headless` y `--mute-audio`.
- Nunca abrir el juego directamente en el escritorio.
- No reproducir música ni efectos de sonido durante las pruebas.
- No modificar el volumen general de Windows.

**Estas reglas aplican para:**
- Auditorías.
- Tests funcionales y de regresión.
- Pruebas de gameplay.
- Bots de supervivencia.
- Tests de rendimiento.
- Capturas y validaciones visuales.
- Cualquier futura ejecución del juego.

**Restricciones eliminadas:** Las restricciones temporales de la tarea anterior (no ejecutar Playwright, no abrir Chromium, no modificar index.html) ya no aplican. El proyecto SURVIVOL mantiene sus configuraciones de prueba estándar (Playwright + Chromium headless, sin audio) de manera permanente.
