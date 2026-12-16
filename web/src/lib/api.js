export class AuthError extends Error {}

async function call(method, url, body) {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && url !== '/api/login') throw new AuthError(data.error || 'Entre de novo.');
  if (!res.ok) throw new Error(data.error || `Erro ${res.status}`);
  return data;
}

export const api = {
  session: () => call('GET', '/api/session'),
  login: (user, password) => call('POST', '/api/login', { user, password }),
  logout: () => call('POST', '/api/logout', {}),
  tasks: () => call('GET', '/api/tasks'),
  week: (week) => call('GET', `/api/weeks/${week}`),
  setDone: (week, taskId, done) =>
    call('PUT', `/api/weeks/${week}/tasks/${encodeURIComponent(taskId)}`, { done }),
};
