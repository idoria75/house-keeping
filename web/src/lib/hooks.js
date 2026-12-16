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

// Current time, refreshed each minute so "today" moves at midnight.
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

function withMark(marks, taskId, mark) {
  const next = { ...marks };
  if (mark) next[taskId] = mark;
  else delete next[taskId];
  return next;
}

/**
 * Tasks, the marks of the shown week, and live updates from the other person.
 * marks: { [taskId]: { by, at } }, or null while the week loads.
 */
export function useBoard(week, user, onAuthLost) {
  const [tasks, setTasks] = useState(null);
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
        .then((r) => setWeeks((prev) => ({ ...prev, [r.week]: r.done })))
        .catch(fail),
    [fail],
  );

  useEffect(() => {
    api.tasks().then(setTasks).catch(fail);
  }, [fail]);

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
      if (opened) {
        // Missed events while away: keep only the shown week and fetch it again.
        setWeeks((prev) => ({ [weekRef.current]: prev[weekRef.current] }));
        loadWeek(weekRef.current);
      }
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
      if (ev.type !== 'mark') return;
      setWeeks((prev) => (prev[ev.week] ? { ...prev, [ev.week]: withMark(prev[ev.week], ev.taskId, ev.mark) } : prev));
    };
    return () => {
      clearTimeout(retry);
      es.close();
    };
  }, [generation, loadWeek, onAuthLost]);

  // Phones freeze background tabs: refresh when the app comes back.
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && loadWeek(weekRef.current);
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [loadWeek]);

  const marks = weeks[week] ?? null;

  const toggle = useCallback(
    async (task) => {
      if (!marks) return;
      const w = week;
      const before = marks[task.id] || null;
      const optimistic = before ? null : { by: user, at: new Date().toISOString() };
      setWeeks((prev) => ({ ...prev, [w]: withMark(prev[w] || {}, task.id, optimistic) }));
      try {
        const r = await api.setDone(w, task.id, !before);
        setWeeks((prev) => ({ ...prev, [w]: withMark(prev[w] || {}, task.id, r.mark) }));
      } catch (err) {
        setWeeks((prev) => ({ ...prev, [w]: withMark(prev[w] || {}, task.id, before) }));
        fail(err);
      }
    },
    [marks, week, user, fail],
  );

  return { tasks, marks, toggle, live, error, clearError: () => setError(null) };
}
