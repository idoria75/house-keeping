import { useCallback, useEffect, useState } from 'react';
import { api } from './lib/api.js';
import Login from './Login.jsx';
import Planner from './Planner.jsx';

export default function App() {
  // undefined = still asking the server, null = signed out
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    api
      .session()
      .then((s) => setUser(s.user))
      .catch(() => setUser(null));
  }, []);

  const signedOut = useCallback(() => setUser(null), []);
  const logout = useCallback(() => {
    api.logout().finally(signedOut);
  }, [signedOut]);

  if (user === undefined) return <div className="boot">Carregando…</div>;
  if (!user) return <Login onLogin={setUser} />;
  return <Planner user={user} onLogout={logout} onAuthLost={signedOut} />;
}
