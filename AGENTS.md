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
