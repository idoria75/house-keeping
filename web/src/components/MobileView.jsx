// Day view from Mobile.dc.html: a strip of the 7 days, then the chosen day.
import { useEffect, useRef } from 'react';
import { FIRST_HOUR } from '../lib/theme.js';
import { DayColumn, EditBar, HourLabels, Legend, Me, PeopleRow, Progress, Tools, WeekNav } from './parts.jsx';

export default function MobileView({ b }) {
  const sel = b.days[b.day];
  const sheet = useRef(null);

  // Open at the current hour (one hour above it), and again on "Hoje".
  useEffect(() => {
    const el = sheet.current;
    if (!el) return;
    const hh = parseFloat(getComputedStyle(el).getPropertyValue('--hh')) || 72;
    const h = new Date().getHours();
    el.scrollTop = Math.max(0, (h - 1 - FIRST_HOUR) * hh);
  }, [b.scrollTick]);

  return (
    <div className="mob">
      <header className="mob__header">
        <div className="mob__title">
          <h1>Nossa semana</h1>
          <span className="mob__range">{b.range}</span>
        </div>
        <WeekNav onToday={b.onToday} onPrev={b.onPrev} onNext={b.onNext} />
      </header>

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

      <div className="mob__info">
        <div className="mob__counts">
          <span className="strong">{b.summary}</span>
          <span className="muted">dia: {sel.doneCount}/{sel.countable}</span>
        </div>
        <Progress done={b.doneCount} total={b.taskCount} />
        <Legend />
        <div className="mob__tools">
          <Me user={b.user} onPassword={b.onPassword} onLogout={b.onLogout} />
          <span className="mob__toolbtns"><Tools b={b} /></span>
        </div>
        <EditBar b={b} />
      </div>

      <div className="mob__sheet" role="tabpanel" ref={sheet}>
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
      </div>
    </div>
  );
}
