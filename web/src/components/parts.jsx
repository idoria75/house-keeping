// Pieces shared by the desktop and mobile layouts.
import { COLORS, DONE, FIRST_HOUR, HOUR_ROWS, LEGEND, NAMES } from '../lib/theme.js';
import { fmtHour } from '../lib/dates.js';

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

export function Me({ user, onLogout }) {
  return (
    <span className="me">
      Você: <b>{NAMES[user]}</b> ·{' '}
      <button type="button" className="link" onClick={onLogout}>Sair</button>
    </span>
  );
}

export function HourLabels() {
  return (
    <div>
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

export function DayColumn({ day, marks, variant, onToggle }) {
  return (
    <div className={`col${day.isToday ? ' col--today' : ''}`}>
      {day.tasks.map((t) => (
        <TaskBlock key={t.id} task={t} mark={marks?.[t.id]} dayName={day.name} variant={variant} onToggle={onToggle} loading={!marks} />
      ))}
    </div>
  );
}

function TaskBlock({ task, mark, dayName, variant, onToggle, loading }) {
  const ok = Boolean(mark);
  const [bg, fg] = ok ? DONE : COLORS[`${task.who}-${task.kind}`];
  const both = task.who === 'both';
  const style = {
    top: `calc((${task.start} - ${FIRST_HOUR}) * var(--hh) + 1px)`,
    height: `calc(${task.end - task.start} * var(--hh) - 2px)`,
    left: task.who === 'thai' ? 'calc(50% + 1px)' : '2px',
    width: both ? 'calc(100% - 4px)' : 'calc(50% - 3px)',
    background: bg,
    color: fg,
  };
  const by = ok ? NAMES[mark.by] || mark.by : '';
  const label = `${task.title}, ${NAMES[task.who]}, ${dayName} ${fmtHour(task.start)}${ok ? `, concluída por ${by}` : ''}`;

  return (
    <button
      type="button"
      className={`task task--${variant}`}
      style={style}
      aria-pressed={ok}
      aria-label={label}
      aria-busy={loading || undefined}
      title={ok ? `Feito por ${by}` : undefined}
      onClick={() => onToggle(task)}
    >
      <span className="task__title">{task.title}</span>
      {ok && (
        <span className="task__done"><Check /> Feito</span>
      )}
      <span className="task__time">{fmtHour(task.start)}–{fmtHour(task.end)}</span>
      {variant === 'mobile' && <span className="task__who">{NAMES[task.who]}</span>}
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
