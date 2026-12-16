import { useState } from 'react';
import { addDays, DIAS, isoDate, mondayOf, rangeLabel, startOfDay, weekdayIndex } from './lib/dates.js';
import { useBoard, useMediaQuery, useNow } from './lib/hooks.js';
import DesktopView from './components/DesktopView.jsx';
import MobileView from './components/MobileView.jsx';
import { Notices } from './components/parts.jsx';

export default function Planner({ user, onLogout, onAuthLost }) {
  const now = useNow();
  const [offset, setOffset] = useState(0);
  const [day, setDay] = useState(() => weekdayIndex(new Date()));
  const wide = useMediaQuery('(min-width: 900px)');

  const today = startOfDay(now).getTime();
  const monday = addDays(mondayOf(now), 7 * offset);
  const week = isoDate(monday);
  const { tasks, marks, toggle, live, error, clearError } = useBoard(week, user, onAuthLost);

  if (!tasks) {
    return (
      <>
        <div className="boot">Carregando…</div>
        <Notices live={live} error={error} onDismiss={clearError} />
      </>
    );
  }

  const isDone = (t) => Boolean(marks?.[t.id]);
  const days = DIAS.map((name, index) => {
    const date = addDays(monday, index);
    const dayTasks = tasks.filter((t) => t.day === index);
    return {
      index,
      name,
      date,
      isToday: date.getTime() === today,
      tasks: dayTasks,
      doneCount: dayTasks.filter(isDone).length,
    };
  });
  const doneCount = tasks.filter(isDone).length;

  const board = {
    user,
    days,
    day,
    marks,
    range: rangeLabel(monday),
    summary: `${doneCount} de ${tasks.length} concluídas`,
    doneCount,
    taskCount: tasks.length,
    onToggle: toggle,
    onPickDay: setDay,
    onPrev: () => setOffset((o) => o - 1),
    onNext: () => setOffset((o) => o + 1),
    onToday: () => {
      setOffset(0);
      setDay(weekdayIndex(new Date()));
    },
    onLogout,
  };

  return (
    <>
      {wide ? <DesktopView b={board} /> : <MobileView b={board} />}
      <Notices live={live} error={error} onDismiss={clearError} />
    </>
  );
}
