// Survivol Tasks API — Cloudflare Worker
// La pagina publica se llama tareas.html; este Worker no necesita conocer su nombre.
// Actualiza el archivo tareas.json del repositorio configurado.
// Configurá estas variables en Cloudflare > Worker > Settings > Variables and Secrets:
// GH_OWNER, GH_REPO, GH_BRANCH, GH_FILE_PATH (variables)
// GH_TOKEN y EDIT_KEY (secrets)

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Survivol-Key',
  'Access-Control-Max-Age': '86400',
  'Vary': 'Origin'
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

function checkConfig(env) {
  const required = ['GH_OWNER', 'GH_REPO', 'GH_BRANCH', 'GH_TOKEN', 'EDIT_KEY'];
  const missing = required.filter(key => !env[key]);
  if (missing.length) throw new Error(`Faltan variables de Cloudflare: ${missing.join(', ')}`);
}

function githubHeaders(env) {
  return {
    'Accept': 'application/vnd.github+json',
    'Authorization': `Bearer ${env.GH_TOKEN}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'Survivol-Tasks-Worker'
  };
}

function contentsUrl(env) {
  const path = (env.GH_FILE_PATH || 'tareas.json').split('/').map(encodeURIComponent).join('/');
  return `https://api.github.com/repos/${encodeURIComponent(env.GH_OWNER)}/${encodeURIComponent(env.GH_REPO)}/contents/${path}?ref=${encodeURIComponent(env.GH_BRANCH)}`;
}

function decodeBase64Utf8(value) {
  const binary = atob(String(value).replace(/\s/g, ''));
  const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function encodeUtf8Base64(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

async function readGitHubTasks(env) {
  const response = await fetch(contentsUrl(env), { headers: githubHeaders(env), cache: 'no-store' });
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 500);
    throw new Error(`GitHub no pudo leer ${env.GH_FILE_PATH || 'tareas.json'} (${response.status}): ${detail}`);
  }
  const file = await response.json();
  if (!file.sha || !file.content) throw new Error('GitHub devolvió un archivo sin SHA o contenido.');
  const data = JSON.parse(decodeBase64Utf8(file.content));
  if (!data || !Array.isArray(data.tasks)) throw new Error('tareas.json debe contener un array "tasks".');
  return { sha: file.sha, tasks: data.tasks, updatedAt: data.updatedAt || null };
}

function validateOwner(owner) {
  return owner === '' || owner === 'Tade' || owner === 'Martín';
}

function applyOperation(tasks, operation) {
  if (!operation || typeof operation !== 'object') throw new Error('La operación enviada no es válida.');

  if (operation.type === 'add') {
    const task = operation.task || {};
    const id = String(task.id || '').trim();
    const text = String(task.text || '').trim();
    if (!id || !text || text.length > 120) throw new Error('La tarea necesita un ID y un texto de hasta 120 caracteres.');
    if (!validateOwner(task.owner || '')) throw new Error('El responsable no es válido.');
    // Si el navegador reintenta un alta, no duplica la tarea.
    if (!tasks.some(item => String(item.id) === id)) {
      tasks.push({ id, text, done: false, owner: task.owner || '' });
    }
    return;
  }

  const id = String(operation.id || '');
  const task = tasks.find(item => String(item.id) === id);
  if (!task) throw new Error('No se encontró la tarea. Actualizá la página e intentá nuevamente.');

  if (operation.type === 'setDone') {
    if (typeof operation.done !== 'boolean') throw new Error('El estado de la tarea no es válido.');
    task.done = operation.done;
    return;
  }

  if (operation.type === 'setOwner') {
    if (!validateOwner(operation.owner)) throw new Error('El responsable debe ser vacío, Tade o Martín.');
    task.owner = operation.owner;
    return;
  }

  throw new Error('Tipo de operación desconocido.');
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });

    const url = new URL(request.url);
    try {
      checkConfig(env);

      if (url.pathname === '/health' && request.method === 'GET') {
        return jsonResponse({ ok: true, service: 'Survivol Tasks API', repository: `${env.GH_OWNER}/${env.GH_REPO}`, file: env.GH_FILE_PATH || 'tareas.json' });
      }

      if (url.pathname === '/tasks' && request.method === 'GET') {
        const current = await readGitHubTasks(env);
        return jsonResponse({ tasks: current.tasks, updatedAt: current.updatedAt });
      }

      if (url.pathname === '/update' && request.method === 'POST') {
        const suppliedKey = request.headers.get('X-Survivol-Key') || '';
        if (suppliedKey !== env.EDIT_KEY) return jsonResponse({ ok: false, error: 'Clave de edición incorrecta.' }, 401);

        let operation;
        try {
          operation = await request.json();
        } catch {
          return jsonResponse({ ok: false, error: 'El cuerpo de la solicitud no es JSON válido.' }, 400);
        }

        // Conflictos simultáneos se reintentan leyendo la versión más reciente del JSON.
        // Las operaciones setDone/setOwner y el alta por ID evitan sobrescrituras entre usuarios.
        for (let attempt = 1; attempt <= 5; attempt++) {
          const current = await readGitHubTasks(env);
          const updatedTasks = structuredClone(current.tasks);
          try {
            applyOperation(updatedTasks, operation);
          } catch (error) {
            return jsonResponse({ ok: false, error: error.message }, 400);
          }

          const updatedAt = new Date().toISOString();
          const nextData = JSON.stringify({ version: 1, updatedAt, tasks: updatedTasks }, null, 2) + '\n';
          const writeResponse = await fetch(contentsUrl(env), {
            method: 'PUT',
            headers: { ...githubHeaders(env), 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: 'chore: update Survivol tasks',
              content: encodeUtf8Base64(nextData),
              sha: current.sha,
              branch: env.GH_BRANCH
            })
          });

          if (writeResponse.ok) {
            return jsonResponse({ ok: true, tasks: updatedTasks, updatedAt });
          }

          if (writeResponse.status === 409) continue;
          const detail = (await writeResponse.text()).slice(0, 500);
          return jsonResponse({ ok: false, error: `GitHub rechazó el guardado (${writeResponse.status}): ${detail}` }, 502);
        }

        return jsonResponse({ ok: false, error: 'Hubo muchas modificaciones simultáneas. Esperá un segundo y volvé a intentar.' }, 409);
      }

      return jsonResponse({ ok: false, error: 'Ruta no encontrada.' }, 404);
    } catch (error) {
      return jsonResponse({ ok: false, error: error.message || 'Error interno del Worker.' }, 500);
    }
  }
};