import { useEffect, useRef, useState } from 'react';
import { fmtHour } from '../lib/dates.js';
import { FIRST_HOUR, KINDS, NAMES } from '../lib/theme.js';
import { api, AuthError } from '../lib/api.js';

// Native modal <dialog>: focus trap, Esc to close and a backdrop for free.
function Modal({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.open && d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <h2 className="modal__title">{title}</h2>
      {children}
    </dialog>
  );
}

// The user's settings, in a panel that slides in from the right.
export function SideMenu({ user, onPassword, onLogout, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.open && d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="drawer"
      aria-label="Menu"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div className="drawer__head">
        <span className={`avatar avatar--${user}`} aria-hidden="true">{NAMES[user][0]}</span>
        <div className="drawer__who">
          <span className="hint">Você está como</span>
          <b>{NAMES[user]}</b>
        </div>
        <button type="button" className="round drawer__close" aria-label="Fechar menu" onClick={onClose} autoFocus>
          ×
        </button>
      </div>
      <nav className="drawer__items">
        <button type="button" className="drawer__item" onClick={onPassword}>Trocar senha</button>
        <button type="button" className="drawer__item drawer__item--out" onClick={onLogout}>Sair</button>
      </nav>
    </dialog>
  );
}

function Choice({ name, value, options, onChange }) {
  return (
    <div className="choice" role="radiogroup">
      {options.map(([id, label]) => (
        <label key={id} className={`choice__opt choice__opt--${id}`}>
          <input type="radio" name={name} value={id} checked={value === id} onChange={() => onChange(id)} />
          {label}
        </label>
      ))}
    </div>
  );
}

const TIMES = Array.from({ length: (24 - FIRST_HOUR) * 4 + 1 }, (_, i) => FIRST_HOUR + i / 4);

/**
 * Create or change a task. `task` is an existing task, or a draft { day, start, end, who }.
 * onSave(fields, weekly, scope) and onDelete(scope) return promises; errors show in the form.
 * scope, for an existing weekly task: 'week' (only the week shown) or 'onward' (it and later).
 */
export function TaskEditor({ task, isNew, days, weekLabel, onSave, onDelete, onClose }) {
  const [f, setF] = useState(() => ({
    title: task.title ?? '',
    who: task.who ?? 'ivan',
    kind: task.kind ?? 'duty',
    day: task.day ?? 0,
    start: task.start ?? 19,
    end: task.end ?? 20,
    priority: task.priority ?? false,
  }));
  const [weekly, setWeekly] = useState(isNew ? true : task.weekly);
  const [scope, setScope] = useState('week');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((prev) => ({ ...prev, [k]: v }));

  async function act(fn) {
    setBusy(true);
    setError('');
    try {
      await fn();
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  function submit(e) {
    e.preventDefault();
    if (f.end <= f.start) return setError('O fim deve ser depois do início.');
    act(() => onSave({ ...f, title: f.title.trim(), priority: f.kind !== 'work' && f.priority }, weekly, scope));
  }

  function remove() {
    const which = !task.weekly
      ? 'desta semana'
      : scope === 'week'
        ? `só na semana de ${weekLabel} (as outras semanas ficam como estão)`
        : `de ${weekLabel} em diante (as semanas anteriores ficam como estão)`;
    if (window.confirm(`Excluir "${task.title}" ${which}?`)) act(() => onDelete(scope));
  }

  return (
    <Modal title={isNew ? 'Nova tarefa' : 'Editar tarefa'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label className="field">
          Nome
          <input value={f.title} maxLength={60} required autoFocus onChange={(e) => set('title')(e.target.value)} />
        </label>

        <fieldset className="field">
          <legend>De quem</legend>
          <Choice name="who" value={f.who} onChange={set('who')} options={Object.entries(NAMES)} />
        </fieldset>

        <fieldset className="field">
          <legend>Tipo</legend>
          <Choice name="kind" value={f.kind} onChange={set('kind')} options={Object.entries(KINDS)} />
          {f.kind === 'work' && <span className="hint">Trabalho aparece na grade, mas não se marca nem conta no total.</span>}
        </fieldset>

        <div className="row3">
          <label className="field">
            Dia
            <select value={f.day} onChange={(e) => set('day')(Number(e.target.value))}>
              {days.map((d) => (
                <option key={d.index} value={d.index}>{d.name} {d.date.getDate()}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Início
            <select value={f.start} onChange={(e) => set('start')(Number(e.target.value))}>
              {TIMES.slice(0, -1).map((t) => <option key={t} value={t}>{fmtHour(t)}</option>)}
            </select>
          </label>
          <label className="field">
            Fim
            <select value={f.end} onChange={(e) => set('end')(Number(e.target.value))}>
              {TIMES.slice(1).map((t) => <option key={t} value={t}>{fmtHour(t)}</option>)}
            </select>
          </label>
        </div>

        {f.kind !== 'work' && (
          <label className="checkline">
            <input type="checkbox" checked={f.priority} onChange={(e) => set('priority')(e.target.checked)} />
            <span className="checkline__text">
              Prioridade alta
              <span className="hint">Aparece em “Atenção” até ser feita.</span>
            </span>
          </label>
        )}

        {isNew ? (
          <fieldset className="field">
            <legend>Repetir</legend>
            <Choice
              name="weekly"
              value={weekly ? 'yes' : 'no'}
              onChange={(v) => setWeekly(v === 'yes')}
              options={[['yes', 'Toda semana'], ['no', `Só em ${weekLabel}`]]}
            />
          </fieldset>
        ) : task.weekly ? (
          <fieldset className="field">
            <legend>Tarefa semanal: alterar</legend>
            <Choice
              name="scope"
              value={scope}
              onChange={setScope}
              options={[['week', 'Só esta semana'], ['onward', 'Esta e as próximas']]}
            />
            <span className="hint">
              {scope === 'week'
                ? `Muda ou exclui só em ${weekLabel}. As outras semanas ficam como estão.`
                : `Vale de ${weekLabel} em diante. As semanas anteriores ficam como estão.`}
            </span>
          </fieldset>
        ) : (
          <p className="hint">Só nesta semana ({weekLabel}).</p>
        )}

        {error && <p className="form__error" role="alert">{error}</p>}

        <div className="form__actions">
          {!isNew && (
            <button type="button" className="danger" onClick={remove} disabled={busy}>Excluir</button>
          )}
          <span className="spacer" />
          <button type="button" className="pill" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className="primary primary--small" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </Modal>
  );
}

export function PasswordDialog({ user, onClose, onAuthLost }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (next.length < 8) return setError('A nova senha deve ter pelo menos 8 caracteres.');
    if (next !== again) return setError('As duas novas senhas não são iguais.');
    setBusy(true);
    setError('');
    try {
      await api.changePassword(current, next);
      setDone(true);
    } catch (err) {
      if (err instanceof AuthError) onAuthLost();
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <Modal title="Trocar senha" onClose={onClose}>
      {done ? (
        <div className="form">
          <p>Senha trocada. Nos outros aparelhos de {NAMES[user]}, entre de novo com a senha nova.</p>
          <div className="form__actions">
            <span className="spacer" />
            <button type="button" className="primary primary--small" onClick={onClose} autoFocus>OK</button>
          </div>
        </div>
      ) : (
        <form className="form" onSubmit={submit}>
          <input type="text" name="username" autoComplete="username" value={user} readOnly hidden />
          <label className="field">
            Senha atual
            <input type="password" autoComplete="current-password" value={current} required autoFocus onChange={(e) => setCurrent(e.target.value)} />
          </label>
          <label className="field">
            Nova senha (8 ou mais caracteres)
            <input type="password" autoComplete="new-password" value={next} required minLength={8} onChange={(e) => setNext(e.target.value)} />
          </label>
          <label className="field">
            Repita a nova senha
            <input type="password" autoComplete="new-password" value={again} required onChange={(e) => setAgain(e.target.value)} />
          </label>
          {error && <p className="form__error" role="alert">{error}</p>}
          <div className="form__actions">
            <span className="spacer" />
            <button type="button" className="pill" onClick={onClose} disabled={busy}>Cancelar</button>
            <button type="submit" className="primary primary--small" disabled={busy}>{busy ? 'Salvando…' : 'Trocar'}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}
