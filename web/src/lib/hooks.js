import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { api, AuthError } from './api.js';

export function useMediaQuery(query) {
  return useSyncExternalStore(
    (cb) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', cb);
      return () => mql.removeEventListener('change', cb);
    },
    () => window.matchMedia(query).matches,
  );
}

// Current time, refreshed each minute so "today" and the now-line move.
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

// "#/numeros" -> "numeros"; anything else -> "".
export function useRoute() {
  const read = () => window.location.hash.replace(/^#\/?/, '');
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const go = useCallback((r) => {
    window.location.hash = r ? `/${r}` : '';
  }, []);
  return [route, go];
}

function withMark(marks, taskId, mark) {
  const next = { ...marks };
  if (mark) next[taskId] = mark;
  else delete next[taskId];
  return next;
}

/**
 * The shown week's tasks and marks, with live updates from the other person.
 * Returns data = { tasks, done } or null while the week loads.
 */
export function useBoard(week, user, onAuthLost) {
  const [weeks, setWeeks] = useState({});
  const [live, setLive] = useState(true);
  const [error, setError] = useState(null);
  const [generation, setGeneration] = useState(0);
  const weekRef = useRef(week);
  weekRef.current = week;

  const fail = useCallback(
    (err) => {
      if (err instanceof AuthError) onAuthLost();
      else setError(err.message || 'Algo deu errado.');
    },
    [onAuthLost],
  );

  const loadWeek = useCallback(
    (w) =>
      api
        .week(w)
        .then((r) => setWeeks((prev) => ({ ...prev, [r.week]: { tasks: r.tasks, done: r.done } })))
        .catch(fail),
    [fail],
  );

  // Tasks changed (here or on the other phone): a weekly change can reach later weeks,
  // so forget the other weeks and reload the shown one.
  const reloadAll = useCallback(() => {
    setWeeks((prev) => ({ [weekRef.current]: prev[weekRef.current] }));
    return loadWeek(weekRef.current);
  }, [loadWeek]);

  useEffect(() => {
    loadWeek(week);
  }, [week, loadWeek]);

  // Live updates. EventSource retries dropped connections itself, but gives up on an
  // error status (for example 502 from Caddy while the app restarts): then start again.
  useEffect(() => {
    const es = new EventSource('/api/stream');
    let opened = generation > 0;
    let retry;
    es.onopen = () => {
      setLive(true);
      if (opened) reloadAll(); // events may have been missed while away
      opened = true;
    };
    es.onerror = () => {
      setLive(false);
      if (es.readyState === EventSource.CLOSED) {
        api
          .session()
          .then((s) => {
            if (!s.user) onAuthLost();
            else retry = setTimeout(() => setGeneration((g) => g + 1), 5000);
          })
          .catch(() => {
            retry = setTimeout(() => setGeneration((g) => g + 1), 5000);
          });
      }
    };
    es.onmessage = (e) => {
      const ev = JSON.parse(e.data);
      if (ev.type === 'tasks') reloadAll();
      if (ev.type !== 'mark') return;
      setWeeks((prev) =>
        prev[ev.week] ? { ...prev, [ev.week]: { ...prev[ev.week], done: withMark(prev[ev.week].done, ev.taskId, ev.mark) } } : prev,
      );
    };
    return () => {
      clearTimeout(retry);
      es.close();
    };
  }, [generation, reloadAll, onAuthLost]);

  // Phones freeze background tabs: refresh when the app comes back.
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && loadWeek(weekRef.current);
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [loadWeek]);

  const data = weeks[week] ?? null;

  const setMark = (w, id, mark) =>
    setWeeks((prev) => (prev[w] ? { ...prev, [w]: { ...prev[w], done: withMark(prev[w].done, id, mark) } } : prev));

  const toggle = useCallback(
    async (task) => {
      if (!data || task.kind === 'work') return;
      const w = week;
      const before = data.done[task.id] || null;
      setMark(w, task.id, before ? null : { by: user, at: new Date().toISOString() });
      try {
        const r = await api.setDone(w, task.id, !before);
        setMark(w, task.id, r.mark);
      } catch (err) {
        setMark(w, task.id, before);
        fail(err);
      }
    },
    [data, week, user, fail],
  );

  // Task edits: the caller shows errors in its own form, so they are re-thrown.
  const run = useCallback(
    async (promise) => {
      try {
        await promise;
      } catch (err) {
        if (err instanceof AuthError) onAuthLost();
        throw err;
      }
      await reloadAll();
    },
    [onAuthLost, reloadAll],
  );

  const edits = {
    add: (fields, weekly) => run(api.addTask(week, fields, weekly)),
    edit: (id, fields, scope) => run(api.editTask(week, id, fields, scope)),
    remove: (id, scope) => run(api.deleteTask(week, id, scope)),
  };

  return { data, toggle, edits, live, error, clearError: () => setError(null), fail };
}
