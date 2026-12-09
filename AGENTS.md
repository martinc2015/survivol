# AGENTS.md — Survivol

## Identidad Git y publicación de Survivol

- Cuenta GitHub predeterminada: `martinc2015`.
- Todos los commits de este repositorio deben utilizar esa identidad.
- Todos los push deben autenticarse con esa cuenta.
- Antes de realizar un commit, verificar `git config user.name` y `git config user.email`.
- Antes de hacer push, verificar que la autenticación corresponda a `martinc2015`.
- La rama principal de publicación es `main`.
- El destino habitual es `origin/main`.
- No utilizar otra cuenta salvo autorización explícita del usuario.
- No modificar la configuración Git global de otros proyectos.
- No incluir archivos temporales, probes ni resultados de auditoría en commits.
- Siempre verificar el diff y los archivos staged antes de publicar.

### Configuración local aplicada (referencia)

- Identidad Git local (solo este repo): `MartinC` / `11464957+martinc2015@users.noreply.github.com` (noreply oficial de GitHub, obtenido del perfil público de `martinc2015`).
- Remote `origin`: `https://martinc2015@github.com/martinc2015/survivol.git` (usuario fijado en URL para seleccionar credencial de `martinc2015` en este repo).
- `credential.username` local: `martinc2015`.
- No se modificó la configuración global de Git ni credenciales de otros proyectos.

### Verificación rápida antes de publicar

```powershell
git config --local user.name
git config --local user.email
git remote -v
```

Resultado esperado: nombre/correo de `martinc2015` y remote con `martinc2015@github.com`.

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
