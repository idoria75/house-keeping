// Card lists: the whole week ("Lista") and what needs attention ("Atenção").
// Work blocks are left out. Tap the circle to mark done; tap the card to edit it.
import { COLORS, DONE, KINDS, NAMES } from '../lib/theme.js';
import { fmtHour } from '../lib/dates.js';
import { byDayTime, countable, isLate } from '../lib/tasks.js';

const Check = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 12.5l5 5L20 6.5" />
  </svg>
);

export function Badge({ kind }) {
  return kind === 'late' ? (
    <span className="badge badge--late"><span aria-hidden="true">◷</span> Atrasada</span>
  ) : (
    <span className="badge badge--prio"><span aria-hidden="true">!</span> Prioridade</span>
  );
}

function TaskCard({ task, day, mark, late, showDay, onToggle, onEdit, loading }) {
  const ok = Boolean(mark);
  const by = ok ? NAMES[mark.by] || mark.by : '';
  const when = `${fmtHour(task.start)}–${fmtHour(task.end)}`;
  const swatch = ok ? DONE[0] : COLORS[`${task.who}-${task.kind}`][0];
  return (
    <li className={`tcard${ok ? ' tcard--done' : ''}${late ? ' tcard--late' : ''}`}>
      <span className="tcard__stripe" style={{ background: swatch }} aria-hidden="true" />
      <button type="button" className="tcard__body" onClick={() => onEdit(task)} title="Editar">
        <span className="tcard__title">{task.title}</span>
        <span className="tcard__meta">
          {showDay && `${day.name} ${day.date.getDate()} · `}
          {when} · {NAMES[task.who]} · {KINDS[task.kind].toLowerCase()}
          {task.weekly ? '' : ' · só nesta semana'}
        </span>
        {(late || (task.priority && !ok) || ok) && (
          <span className="tcard__badges">
            {late && <Badge kind="late" />}
            {task.priority && !ok && <Badge kind="prio" />}
            {ok && <span className="tcard__by">Feito por {by}</span>}
          </span>
        )}
      </button>
      <button
        type="button"
        className="tcard__check"
        aria-pressed={ok}
        aria-busy={loading || undefined}
        aria-label={ok ? `Desmarcar ${task.title}, ${day.name} ${fmtHour(task.start)}` : `Marcar ${task.title}, ${day.name} ${fmtHour(task.start)}, como feita`}
        onClick={() => onToggle(task)}
      >
        <Check />
      </button>
    </li>
  );
}

function Cards({ b, tasks, showDay }) {
  return (
    <ul className="tcards">
      {tasks.map((t) => (
        <TaskCard
          key={t.id}
          task={t}
          day={b.days[t.day]}
          mark={b.done?.[t.id]}
          late={isLate(t, b.monday, b.done, b.now)}
          showDay={showDay}
          loading={!b.done}
          onToggle={b.onToggle}
          onEdit={b.onEditTask}
        />
      ))}
    </ul>
  );
}

export function WeekList({ b }) {
  return (
    <div className="list">
      <div className="list__top">
        <span className="muted">Toque no círculo para marcar; toque na tarefa para editar.</span>
        <button type="button" className="pill pill--small" onClick={() => b.onNewTask()}>+ Nova tarefa</button>
      </div>
      {b.days.map((d) => {
        const items = d.tasks.filter(countable).sort(byDayTime);
        return (
          <section key={d.index} id={`list-day-${d.index}`} className={`list__day${d.isToday ? ' list__day--today' : ''}`}>
            <h2 className="list__head">
              <span>{d.isToday ? 'Hoje · ' : ''}{d.name} {d.date.getDate()}</span>
              <span className="list__count">{d.doneCount}/{d.countable} feitas</span>
            </h2>
            {items.length ? <Cards b={b} tasks={items} /> : <p className="list__empty">Nada neste dia.</p>}
          </section>
        );
      })}
    </div>
  );
}

export function AttentionList({ b }) {
  const { late, priority } = b.attention;
  return (
    <div className="list">
      <section className="list__day">
        <h2 className="list__head">
          <span>Prioridade alta</span>
          <span className="list__count">{priority.length}</span>
        </h2>
        <p className="list__note">Ainda por fazer. Para dar prioridade, abra a tarefa e ligue “Prioridade alta”.</p>
        {priority.length ? <Cards b={b} tasks={priority} showDay /> : <p className="list__empty">Nenhuma tarefa com prioridade alta pendente.</p>}
      </section>
      <section className="list__day">
        <h2 className="list__head">
          <span>Atrasadas</span>
          <span className="list__count">{late.length}</span>
        </h2>
        <p className="list__note">Não feitas e com o horário já passado, nesta semana.</p>
        {late.length ? <Cards b={b} tasks={late} showDay /> : <p className="list__empty">Nada atrasado.</p>}
      </section>
    </div>
  );
}
