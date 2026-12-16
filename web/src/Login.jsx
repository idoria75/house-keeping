import { useState } from 'react';
import { api } from './lib/api.js';

const LAST_USER = 'tarefas-usuario';

export default function Login({ onLogin }) {
  const [user, setUser] = useState(() => localStorage.getItem(LAST_USER) || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (!user) return setError('Escolha quem é você.');
    setBusy(true);
    setError('');
    try {
      const r = await api.login(user, password);
      localStorage.setItem(LAST_USER, r.user);
      onLogin(r.user);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <form className="login__card" onSubmit={submit}>
        <div className="eyebrow">Ivan &amp; Thai</div>
        <h1>Nossa semana</h1>

        <fieldset className="login__who">
          <legend>Quem é você?</legend>
          {[
            ['ivan', 'Ivan'],
            ['thai', 'Thai'],
          ].map(([id, name]) => (
            <label key={id} className={`who who--${id}`}>
              <input type="radio" name="user" value={id} checked={user === id} onChange={() => setUser(id)} />
              {name}
            </label>
          ))}
        </fieldset>

        {/* For password managers. */}
        <input type="text" name="username" autoComplete="username" value={user} readOnly hidden />

        <label className="login__field">
          Senha
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        {error && <p className="login__error" role="alert">{error}</p>}

        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </main>
  );
}
