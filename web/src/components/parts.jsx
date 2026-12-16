// Pieces shared by the desktop and mobile layouts.
import { useMemo } from 'react';
import { COLORS, DONE, FIRST_HOUR, HOUR_ROWS, LEGEND, NAMES } from '../lib/theme.js';
import { fmtHour } from '../lib/dates.js';
import { layoutDay } from '../lib/layout.js';

const Chevron = ({ dir }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={dir === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
  </svg>
);

const Check = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 12.5l5 5L20 6.5" />
  </svg>
);

export function WeekNav({ onToday, onPrev, onNext }) {
  return (
    <>
      <button type="button" className="pill" onClick={onToday}>Hoje</button>
      <button type="button" className="round" onClick={onPrev} aria-label="Semana anterior"><Chevron dir="left" /></button>
      <button type="button" className="round" onClick={onNext} aria-label="Próxima semana"><Chevron dir="right" /></button>
    </>
  );
}

// Editing on the grid needs a mode; in the lists a tap on a card edits it.
export function Tools({ b }) {
  return (
    <>
      {b.view === 'grid' && (
        <button type="button" className={`pill pill--small${b.editing ? ' pill--on' : ''}`} aria-pressed={b.editing} onClick={b.onToggleEditing}>
          {b.editing ? 'Concluir edição' : 'Editar'}
        </button>
      )}
      <a className="pill pill--small" href="#/numeros">Números</a>
    </>
  );
}

export function ViewTabs({ b, gridLabel }) {
  const n = b.attention.late.length + b.attention.priority.length;
  const options = [
    ['grid', gridLabel],
    ['list', 'Lista'],
    ['attention', n ? `Atenção · ${n}` : 'Atenção'],
  ];
  return (
    <div className="choice choice--small viewtabs" role="radiogroup" aria-label="Visão">
      {options.map(([id, label]) => (
        <label key={id} className="choice__opt">
          <input type="radio" name="view" checked={b.view === id} onChange={() => b.onView(id)} />
          {label}
        </label>
      ))}
    </div>
  );
}

export function EditBar({ b }) {
  if (!b.editing || b.view !== 'grid') return null;
  return (
    <div className="editbar" role="status">
      <span>Toque numa tarefa para mudar, ou num espaço vazio para criar.</span>
      <button type="button" className="pill pill--small" onClick={() => b.onNewTask()}>+ Nova tarefa</button>
    </div>
  );
}

export function Progress({ done, total }) {
  const pct = total ? (100 * done) / total : 0;
  return (
    <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label="Tarefas concluídas na semana">
      <div className="bar__fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Legend({ children }) {
  return (
    <div className="legend">
      {LEGEND.map(([bg, label]) => (
        <span key={label} className="legend__item">
          <span className="legend__swatch" style={{ background: bg }} />
          {label}
        </span>
      ))}
      {children}
    </div>
  );
}

// Opens the side menu with the user's settings.
export function MenuButton({ user, onClick }) {
  return (
    <button
      type="button"
      className={`round avatar avatar--${user}`}
      aria-haspopup="dialog"
      aria-label={`Menu de ${NAMES[user]}`}
      title={`${NAMES[user]}: menu`}
      onClick={onClick}
    >
      {NAMES[user][0]}
    </button>
  );
}

export function HourLabels() {
  return (
    <div className="hours">
      {Array.from({ length: HOUR_ROWS }, (_, n) => (
        <div key={n} className="hour">{FIRST_HOUR + n}h</div>
      ))}
    </div>
  );
}

export function PeopleRow() {
  return (
    <div className="people">
      <span className="people__ivan">Ivan</span>
      <span className="people__thai">Thai</span>
    </div>
  );
}

const nowHour = (now) => now.getHours() + now.getMinutes() / 60;

export function DayColumn({ day, done, variant, editing, now, onToggle, onEditTask, onNewTask }) {
  const places = useMemo(() => layoutDay(day.tasks), [day.tasks]);
  const h = nowHour(now);

  // Edit mode: a tap on empty space creates a task there (left half Ivan, right half Thai).
  function onColumnClick(e) {
    if (!editing || e.target !== e.currentTarget) return;
    const r = e.currentTarget.getBoundingClientRect();
    const hourPx = r.height / HOUR_ROWS;
    const start = Math.min(23, FIRST_HOUR + Math.floor(((e.clientY - r.top) / hourPx) * 2) / 2);
    onNewTask({ day: day.index, start, end: start + 1, who: e.clientX - r.left < r.width / 2 ? 'ivan' : 'thai' });
  }

  return (
    <div className={`col${day.isToday ? ' col--today' : ''}${editing ? ' col--editing' : ''}`} onClick={onColumnClick}>
      {day.tasks.map((t) => (
        <TaskBlock
          key={t.id}
          task={t}
          place={places.get(t.id)}
          mark={done?.[t.id]}
          dayName={day.name}
          variant={variant}
          editing={editing}
          loading={!done}
          onClick={() => (editing ? onEditTask(t) : onToggle(t))}
        />
      ))}
      {day.isToday && h >= FIRST_HOUR && (
        <div className="nowline" style={{ top: `calc(${h - FIRST_HOUR} * var(--hh))` }} aria-hidden="true" />
      )}
    </div>
  );
}

function TaskBlock({ task, place, mark, dayName, variant, editing, loading, onClick }) {
  const work = task.kind === 'work';
  const ok = Boolean(mark) && !work;
  const [bg, fg] = ok ? DONE : COLORS[`${task.who}-${task.kind}`];
  const style = {
    top: `calc((${task.start} - ${FIRST_HOUR}) * var(--hh) + 1px)`,
    height: `calc(${task.end - task.start} * var(--hh) - 2px)`,
    left: `calc(${place.left * 100}% + 2px)`,
    width: `calc(${place.width * 100}% - 3px)`,
    background: bg,
    color: fg,
  };
  const by = ok ? NAMES[mark.by] || mark.by : '';
  const when = `${fmtHour(task.start)}–${fmtHour(task.end)}`;
  const short = task.end - task.start < 1;
  const body = (
    <>
      <span className="task__title">
        {ok && short && <Check />}
        {task.priority && !ok && <span className="task__prio" title="Prioridade alta">!</span>} {task.title}
      </span>
      {ok && !short && (
        <span className="task__done">
          <Check /> Feito{task.who === 'both' ? ` · ${by}` : ''}
        </span>
      )}
      <span className="task__time">{when}</span>
      {variant === 'mobile' && <span className="task__who">{NAMES[task.who]}{work ? ' · trabalho' : ''}</span>}
    </>
  );
  const cls = `task task--${variant}${work ? ' task--work' : ''}${editing ? ' task--editing' : ''}`;

  // Work cannot be ticked: outside edit mode it is a plain block, not a button.
  if (work && !editing) {
    return (
      <div className={cls} style={style} title={`${task.title}, ${NAMES[task.who]}, ${when} (não conta)`}>
        {body}
      </div>
    );
  }

  const label = editing
    ? `Editar ${task.title}, ${NAMES[task.who]}, ${dayName} ${fmtHour(task.start)}`
    : `${task.title}, ${NAMES[task.who]}, ${dayName} ${fmtHour(task.start)}${ok ? `, concluída por ${by}` : ''}`;
  return (
    <button
      type="button"
      className={cls}
      style={style}
      aria-pressed={editing ? undefined : ok}
      aria-label={label}
      aria-busy={loading || undefined}
      title={`${task.title}, ${when}${ok ? ` · feito por ${by}` : ""}`}
      onClick={onClick}
    >
      {body}
    </button>
  );
}

export function Notices({ live, error, onDismiss }) {
  return (
    <>
      {!live && <div className="offline" role="status">Sem conexão com o servidor. Tentando de novo…</div>}
      {error && (
        <div className="toast" role="alert">
          {error}
          <button type="button" className="link" onClick={onDismiss}>Fechar</button>
        </div>
      )}
    </>
  );
}
