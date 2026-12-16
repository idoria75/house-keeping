// "Números": completion per person and per week, and when tasks were marked.
// A done task is early / on the day / late by the calendar day it was marked on,
// against the day it was planned for. Work blocks are left out.
import { useEffect, useState } from 'react';
import { api, AuthError } from '../lib/api.js';
import { MES } from '../lib/dates.js';

const SEGMENTS = [
  ['onDay', 'No dia', '#1E7A43'],
  ['early', 'Adiantada', '#74C18F'],
  ['late', 'Atrasada', '#E9A21B'],
];
const TRACK = '#ECEBE6';
const PERIODS = [4, 8, 12];

const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
const label = (iso) => {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MES[m - 1]}`;
};

export default function Stats({ lastWeek, onBack, onAuthLost }) {
  const [count, setCount] = useState(8);
  const [weeks, setWeeks] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    api
      .stats(lastWeek, count)
      .then((r) => {
        if (!live) return;
        // Leave out the weeks before the app had any tasks.
        const first = r.weeks.findIndex((w) => w.total > 0);
        setWeeks(first === -1 ? [] : r.weeks.slice(first));
      })
      .catch((err) => (err instanceof AuthError ? onAuthLost() : setError(err.message)));
    return () => {
      live = false;
    };
  }, [lastWeek, count, onAuthLost]);

  const sum = (f) => (weeks || []).reduce((n, w) => n + f(w), 0);
  const total = sum((w) => w.total);
  const doneAll = sum((w) => w.done);
  const late = sum((w) => w.late);
  const lateDays = sum((w) => w.lateDays);
  const person = (k) => ({ done: sum((w) => w.people[k].done), total: sum((w) => w.people[k].total) });

  return (
    <div className="stats">
      <div className="stats__inner">
        <header className="stats__header">
          <a className="pill" href="#" onClick={(e) => (e.preventDefault(), onBack())}>← Semana</a>
          <h1>Números</h1>
          <div className="choice choice--small" role="radiogroup" aria-label="Período">
            {PERIODS.map((n) => (
              <label key={n} className="choice__opt">
                <input type="radio" name="period" checked={count === n} onChange={() => setCount(n)} />
                {n} semanas
              </label>
            ))}
          </div>
        </header>

        {error && <p className="form__error" role="alert">{error}</p>}
        {!weeks && !error && <p className="muted">Carregando…</p>}
        {weeks && weeks.length === 0 && <p className="muted">Ainda não há semanas com tarefas.</p>}

        {weeks && weeks.length > 0 && (
          <>
            <section className="tiles" aria-label="Resumo do período">
              <div className="tile tile--hero">
                <span className="tile__label">Concluídas no período</span>
                <span className="tile__hero">{pct(doneAll, total)}%</span>
                <span className="tile__sub">{doneAll} de {total} tarefas</span>
              </div>
              {[
                ['ivan', 'Tarefas do Ivan'],
                ['thai', 'Tarefas da Thai'],
                ['both', 'Tarefas juntos'],
              ].map(([k, name]) => {
                const p = person(k);
                return (
                  <div key={k} className={`tile tile--${k}`}>
                    <span className="tile__label">{name}</span>
                    <span className="tile__value">{pct(p.done, p.total)}%</span>
                    <span className="tile__sub">{p.done} de {p.total}</span>
                  </div>
                );
              })}
              <div className="tile">
                <span className="tile__label">Feitas no dia</span>
                <span className="tile__value">{sum((w) => w.onDay)}</span>
                <span className="tile__sub">adiantadas: {sum((w) => w.early)}</span>
              </div>
              <div className="tile">
                <span className="tile__label">Feitas com atraso</span>
                <span className="tile__value">{late}</span>
                <span className="tile__sub">{late ? `em média ${(lateDays / late).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} dia(s) depois` : 'nenhuma'}</span>
              </div>
            </section>

            <section className="card">
              <h2 className="card__title">Tarefas por semana</h2>
              <p className="card__sub">
                Altura = tarefas da semana. Adiantada: marcada num dia antes do dia da tarefa; atrasada: num dia depois.
                Trabalho não conta.
              </p>
              <WeekChart weeks={weeks} lastWeek={lastWeek} />
              <WeekTable weeks={weeks} lastWeek={lastWeek} />
            </section>
          </>
        )}
      </div>
    </div>
  );
}

function WeekChart({ weeks, lastWeek }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(...weeks.map((w) => w.total), 1);
  const step = max > 40 ? 20 : 10;
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);

  return (
    <figure className="chart">
      <div className="chart__legend" aria-hidden="true">
        {SEGMENTS.map(([, name, color]) => (
          <span key={name} className="legend__item"><span className="chart__key" style={{ background: color }} />{name}</span>
        ))}
        <span className="legend__item"><span className="chart__key" style={{ background: TRACK }} />Não feita</span>
      </div>
      <div className="chart__plot">
        {ticks.map((t) => (
          <div key={t} className="chart__grid" aria-hidden="true" style={{ bottom: `${(100 * t) / top}%` }}>
            <span>{t}</span>
          </div>
        ))}
        <div className="chart__cols">
          {weeks.map((w, i) => {
            let y = 0;
            return (
              <div
                key={w.week}
                className={`chart__col${hover === i ? ' chart__col--on' : ''}`}
                tabIndex={0}
                role="img"
                aria-label={`Semana de ${label(w.week)}: ${w.done} de ${w.total} feitas; ${w.onDay} no dia, ${w.early} adiantadas, ${w.late} atrasadas`}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
              >
                <div className="chart__stack">
                  <div className="chart__track" style={{ height: `${(100 * w.total) / top}%` }} />
                  {SEGMENTS.map(([k, , color]) => {
                    const v = w[k];
                    if (!v) return null;
                    const seg = (
                      <div
                        key={k}
                        className="chart__seg"
                        style={{ bottom: `${(100 * y) / top}%`, height: `${(100 * v) / top}%`, background: color }}
                      />
                    );
                    y += v;
                    return seg;
                  })}
                </div>
                <span className="chart__x" aria-hidden="true">{label(w.week)}{w.week === lastWeek ? '*' : ''}</span>
                {hover === i && <Tip w={w} current={w.week === lastWeek} />}
              </div>
            );
          })}
        </div>
      </div>
      <figcaption className="card__sub">* semana atual, ainda em andamento.</figcaption>
    </figure>
  );
}

function Tip({ w, current }) {
  return (
    <div className="chart__tip" aria-hidden="true">
      <div className="chart__tipHead">Semana de {label(w.week)}{current ? ' (em andamento)' : ''}</div>
      <div><b>{w.done} de {w.total}</b> feitas ({pct(w.done, w.total)}%)</div>
      {SEGMENTS.map(([k, name, color]) => (
        <div key={k} className="chart__tipRow">
          <span className="chart__tipKey" style={{ background: color }} /> <b>{w[k]}</b> {name.toLowerCase()}
        </div>
      ))}
    </div>
  );
}

function WeekTable({ weeks, lastWeek }) {
  return (
    <details className="table">
      <summary>Ver em tabela</summary>
      <div className="table__scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Semana</th>
              <th scope="col">Feitas</th>
              <th scope="col">Ivan</th>
              <th scope="col">Thai</th>
              <th scope="col">Juntos</th>
              <th scope="col">No dia</th>
              <th scope="col">Adiantadas</th>
              <th scope="col">Atrasadas</th>
            </tr>
          </thead>
          <tbody>
            {[...weeks].reverse().map((w) => (
              <tr key={w.week}>
                <th scope="row">{label(w.week)}{w.week === lastWeek ? ' (atual)' : ''}</th>
                <td>{w.done}/{w.total}</td>
                <td>{w.people.ivan.done}/{w.people.ivan.total}</td>
                <td>{w.people.thai.done}/{w.people.thai.total}</td>
                <td>{w.people.both.done}/{w.people.both.total}</td>
                <td>{w.onDay}</td>
                <td>{w.early}</td>
                <td>{w.late}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
