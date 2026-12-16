// Desktop: the week grid from Main.dc.html, or the card lists.
import { DayColumn, EditBar, HourLabels, Legend, MenuButton, PeopleRow, Progress, Tools, ViewTabs, WeekNav } from './parts.jsx';
import { AttentionList, WeekList } from './ListView.jsx';

export default function DesktopView({ b }) {
  return (
    <div className="desk">
      <div className="desk__inner">
        <header className="desk__header">
          <div className="desk__title">
            <div className="eyebrow">Ivan &amp; Thai</div>
            <h1>Tarefas</h1>
          </div>
          <div className="desk__summary">
            <span>{b.summary}</span>
            <Progress done={b.doneCount} total={b.taskCount} />
          </div>
          <div className="desk__nav">
            <Tools b={b} />
            <span className="desk__sep" />
            <WeekNav onToday={b.onToday} onPrev={b.onPrev} onNext={b.onNext} />
            <span className="desk__range">{b.range}</span>
            <span className="desk__sep" />
            <MenuButton user={b.user} onClick={b.onMenu} />
          </div>
        </header>

        <div className="desk__bar">
          <ViewTabs b={b} gridLabel="Semana" />
        </div>

        {b.view === 'grid' && (
          <>
            <Legend />
            <EditBar b={b} />
            <div className="desk__scroll">
              <div className="desk__grid">
                <div className="desk__row desk__row--head">
                  <div />
                  {b.days.map((d) => (
                    <div key={d.index} className="dayhead">
                      <span className="dayhead__name">{d.name}</span>
                      <span className={`num${d.isToday ? ' num--filled' : ''}`}>{d.date.getDate()}</span>
                      <span className="dayhead__progress">{d.doneCount}/{d.countable} feitas</span>
                      <PeopleRow />
                    </div>
                  ))}
                </div>
                <div className="desk__row">
                  <HourLabels />
                  {b.days.map((d) => (
                    <DayColumn
                      key={d.index}
                      day={d}
                      done={b.done}
                      variant="desktop"
                      editing={b.editing}
                      now={b.now}
                      onToggle={b.onToggle}
                      onEditTask={b.onEditTask}
                      onNewTask={b.onNewTask}
                    />
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {b.view === 'list' && <div className="desk__list"><WeekList b={b} /></div>}
        {b.view === 'attention' && <div className="desk__list"><AttentionList b={b} /></div>}
      </div>
    </div>
  );
}
