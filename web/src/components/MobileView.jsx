// Mobile: the day view from Mobile.dc.html, or the card lists of the whole week.
import { useEffect, useRef } from 'react';
import { FIRST_HOUR } from '../lib/theme.js';
import { DayColumn, EditBar, HourLabels, Legend, Me, PeopleRow, Progress, Tools, ViewTabs, WeekNav } from './parts.jsx';
import { AttentionList, WeekList } from './ListView.jsx';

export default function MobileView({ b }) {
  const sel = b.days[b.day];
  const sheet = useRef(null);

  // Day view: open at the current hour (one hour above it), and again on "Hoje".
  useEffect(() => {
    const el = sheet.current;
    if (!el || b.view !== 'grid') return;
    const hh = parseFloat(getComputedStyle(el).getPropertyValue('--hh')) || 72;
    el.scrollTop = Math.max(0, (new Date().getHours() - 1 - FIRST_HOUR) * hh);
  }, [b.scrollTick, b.view]);

  // List view: the day strip jumps to that day's cards (today on opening).
  useEffect(() => {
    const el = sheet.current;
    if (!el) return;
    if (b.view === 'list') {
      const target = el.querySelector(`#list-day-${b.day}`);
      el.scrollTop = target ? target.offsetTop - 8 : 0;
    } else if (b.view === 'attention') {
      el.scrollTop = 0;
    }
  }, [b.view, b.day, b.scrollTick]);

  return (
    <div className="mob">
      <header className="mob__header">
        <div className="mob__title">
          <h1>Tarefas</h1>
          <span className="mob__range">{b.range}</span>
        </div>
        <WeekNav onToday={b.onToday} onPrev={b.onPrev} onNext={b.onNext} />
      </header>

      <div className="mob__views">
        <ViewTabs b={b} gridLabel="Dia" />
      </div>

      {b.view !== 'attention' && (
        <div className="mob__days" role="tablist" aria-label="Dias da semana">
          {b.days.map((d) => (
            <button
              key={d.index}
              type="button"
              role="tab"
              aria-selected={d.index === b.day}
              className="mob__day"
              onClick={() => b.onPickDay(d.index)}
            >
              <span className="mob__dayname">{d.name}</span>
              <span className={`num${d.index === b.day ? ' num--filled' : ''}${d.isToday ? ' num--ring' : ''}`}>
                {d.date.getDate()}
              </span>
            </button>
          ))}
        </div>
      )}

      <div className="mob__info">
        <div className="mob__counts">
          <span className="strong">{b.summary}</span>
          {b.view === 'grid' && <span className="muted">dia: {sel.doneCount}/{sel.countable}</span>}
        </div>
        <Progress done={b.doneCount} total={b.taskCount} />
        {b.view === 'grid' && <Legend />}
        <div className="mob__tools">
          <Me user={b.user} onPassword={b.onPassword} onLogout={b.onLogout} />
          <span className="mob__toolbtns"><Tools b={b} /></span>
        </div>
        <EditBar b={b} />
      </div>

      <div className={`mob__sheet${b.view === 'grid' ? '' : ' mob__sheet--list'}`} ref={sheet}>
        {b.view === 'grid' && (
          <div className="mob__grid">
            <div className="mob__people"><PeopleRow /></div>
            <HourLabels />
            <DayColumn
              day={sel}
              done={b.done}
              variant="mobile"
              editing={b.editing}
              now={b.now}
              onToggle={b.onToggle}
              onEditTask={b.onEditTask}
              onNewTask={b.onNewTask}
            />
          </div>
        )}
        {b.view === 'list' && <WeekList b={b} />}
        {b.view === 'attention' && <AttentionList b={b} />}
      </div>
    </div>
  );
}
