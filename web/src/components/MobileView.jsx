// Day view from Mobile.dc.html: a strip of the 7 days, then the chosen day.
import { DayColumn, HourLabels, Legend, Me, PeopleRow, Progress, WeekNav } from './parts.jsx';

export default function MobileView({ b }) {
  const sel = b.days[b.day];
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
          <span className="muted">dia: {sel.doneCount}/{sel.tasks.length}</span>
        </div>
        <Progress done={b.doneCount} total={b.taskCount} />
        <Legend />
        <Me user={b.user} onLogout={b.onLogout} />
      </div>

      <div className="mob__sheet" role="tabpanel">
        <div className="mob__grid">
          <div className="mob__people"><PeopleRow /></div>
          <HourLabels />
          <DayColumn day={sel} marks={b.marks} variant="mobile" onToggle={b.onToggle} />
        </div>
      </div>
    </div>
  );
}
