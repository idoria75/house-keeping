export class AuthError extends Error {}

async function call(method, url, body) {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = res.status === 204 ? {} : await res.json().catch(() => ({}));
  if (res.status === 401 && url !== '/api/login') throw new AuthError(data.error || 'Entre de novo.');
  if (!res.ok) throw new Error(data.error || `Erro ${res.status}`);
  return data;
}

const taskUrl = (week, id) => `/api/weeks/${week}/tasks/${encodeURIComponent(id)}`;

export const api = {
  session: () => call('GET', '/api/session'),
  login: (user, password) => call('POST', '/api/login', { user, password }),
  logout: () => call('POST', '/api/logout', {}),
  changePassword: (current, next) => call('POST', '/api/password', { current, next }),
  // { week, tasks, done }
  week: (week) => call('GET', `/api/weeks/${week}`),
  setDone: (week, id, done) => call('PUT', taskUrl(week, id), { done }),
  addTask: (week, fields, weekly) => call('POST', `/api/weeks/${week}/tasks`, { ...fields, weekly }),
  // scope: 'week' (only this week) or 'onward' (this week and the ones after it).
  editTask: (week, id, fields, scope) => call('PATCH', taskUrl(week, id), { ...fields, scope }),
  deleteTask: (week, id, scope) => call('DELETE', `${taskUrl(week, id)}?scope=${scope}`),
  stats: (to, weeks) => call('GET', `/api/stats?to=${to}&weeks=${weeks}`),
};
