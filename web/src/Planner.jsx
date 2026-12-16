import { useCallback, useRef, useState } from 'react';
import { addDays, DIAS, isoDate, mondayOf, rangeLabel, startOfDay, weekdayIndex } from './lib/dates.js';
import { useBoard, useMediaQuery, useNow, useRoute } from './lib/hooks.js';
import { attention } from './lib/tasks.js';
import DesktopView from './components/DesktopView.jsx';
import MobileView from './components/MobileView.jsx';
import Stats from './components/Stats.jsx';
import { PasswordDialog, SideMenu, TaskEditor } from './components/Dialogs.jsx';
import { Notices } from './components/parts.jsx';

const VIEW_KEY = 'tarefas-visao';

export default function Planner({ user, onLogout, onAuthLost }) {
  const now = useNow();
  const [route, go] = useRoute();
  const [offset, setOffset] = useState(0);
  const [day, setDay] = useState(() => weekdayIndex(new Date()));
  const [editing, setEditing] = useState(false);
  const [editor, setEditor] = useState(null); // { task, isNew }
  const [password, setPassword] = useState(false);
  const [menu, setMenu] = useState(false);
  const [scrollTick, setScrollTick] = useState(0);
  // Grid, list or attention; remembered per device.
  const [view, setView] = useState(() => localStorage.getItem(VIEW_KEY) || 'grid');
  const changeView = (v) => {
    localStorage.setItem(VIEW_KEY, v);
    setView(v);
    if (v !== 'grid') setEditing(false);
  };
  const wide = useMediaQuery('(min-width: 900px)');

  const today = startOfDay(now).getTime();
  const thisMonday = mondayOf(now);
  const monday = addDays(thisMonday, 7 * offset);
  const week = isoDate(monday);
  const { data, toggle, edits, live, error, clearError } = useBoard(week, user, onAuthLost);

  // While another week loads, keep showing the last tasks (unmarked) instead of a blank page.
  const last = useRef(null);
  if (data) last.current = data;
  const tasks = (data ?? last.current)?.tasks;
  const done = data?.done ?? null;

  const onNewTask = useCallback(
    (draft = {}) => setEditor({ isNew: true, task: { day, start: 19, end: 20, who: user, ...draft } }),
    [day, user],
  );

  const notices = <Notices live={live} error={error} onDismiss={clearError} />;

  if (route === 'numeros') {
    return (
      <>
        <Stats lastWeek={isoDate(thisMonday)} onBack={() => go('')} onAuthLost={onAuthLost} />
        {notices}
      </>
    );
  }

  if (!tasks) {
    return (
      <>
        <div className="boot">Carregando…</div>
        {notices}
      </>
    );
  }

  const counts = (list) => list.filter((t) => t.kind !== 'work');
  const isDone = (t) => Boolean(done?.[t.id]);
  const days = DIAS.map((name, index) => {
    const date = addDays(monday, index);
    const dayTasks = tasks.filter((t) => t.day === index);
    const countable = counts(dayTasks);
    return {
      index,
      name,
      date,
      isToday: date.getTime() === today,
      tasks: dayTasks,
      countable: countable.length,
      doneCount: countable.filter(isDone).length,
    };
  });
  const countable = counts(tasks);
  const doneCount = countable.filter(isDone).length;
  const range = rangeLabel(monday);

  const board = {
    user,
    now,
    days,
    day,
    done,
    editing,
    scrollTick,
    view,
    onView: changeView,
    monday,
    attention: attention(tasks, monday, done, now),
    range,
    summary: `${doneCount} de ${countable.length} concluídas`,
    doneCount,
    taskCount: countable.length,
    onToggle: toggle,
    onPickDay: setDay,
    onPrev: () => setOffset((o) => o - 1),
    onNext: () => setOffset((o) => o + 1),
    onToday: () => {
      setOffset(0);
      setDay(weekdayIndex(new Date()));
      setScrollTick((n) => n + 1);
    },
    onToggleEditing: () => setEditing((e) => !e),
    onEditTask: (task) => setEditor({ isNew: false, task }),
    onNewTask,
    onMenu: () => setMenu(true),
  };

  return (
    <>
      {wide ? <DesktopView b={board} /> : <MobileView b={board} />}
      {editor && (
        <TaskEditor
          key={editor.task.id ?? 'new'}
          task={editor.task}
          isNew={editor.isNew}
          days={days}
          weekLabel={range}
          onSave={(fields, weekly, scope) => (editor.isNew ? edits.add(fields, weekly) : edits.edit(editor.task.id, fields, scope))}
          onDelete={(scope) => edits.remove(editor.task.id, scope)}
          onClose={() => setEditor(null)}
        />
      )}
      {menu && (
        <SideMenu
          user={user}
          onClose={() => setMenu(false)}
          onPassword={() => {
            setMenu(false);
            setPassword(true);
          }}
          onLogout={onLogout}
        />
      )}
      {password && <PasswordDialog user={user} onClose={() => setPassword(false)} onAuthLost={onAuthLost} />}
      {notices}
    </>
  );
}
