import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from './firebase';
import { loadUserPrefs, saveUserProfile } from './projects';
import { DEFAULT_PREFS, type UserPrefs } from './types';

interface Session {
  user: User | null;
  loading: boolean;
  prefs: UserPrefs;
  setPrefs: (p: Partial<UserPrefs>) => void;
}

const Ctx = createContext<Session>({ user: null, loading: true, prefs: DEFAULT_PREFS, setPrefs: () => {} });

function readLocalPrefs(): UserPrefs {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem('texforge-prefs') || '{}') };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function applyTheme(theme: UserPrefs['theme']) {
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  localStorage.setItem('texforge-theme', theme === 'system' ? '' : theme);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [loading, setLoading] = useState(true);
  const [prefs, setPrefsState] = useState<UserPrefs>(readLocalPrefs);

  useEffect(
    () =>
      onAuthStateChanged(auth, async (u) => {
        setUser(u);
        setLoading(false);
        if (u) {
          const remote = await loadUserPrefs(u.uid);
          if (remote) setPrefsState((p) => ({ ...p, ...(remote as Partial<UserPrefs>) }));
          saveUserProfile(u).catch(() => {});
        }
      }),
    [],
  );

  useEffect(() => {
    applyTheme(prefs.theme);
    localStorage.setItem('texforge-prefs', JSON.stringify(prefs));
    if (prefs.theme !== 'system') return;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const fn = () => applyTheme('system');
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, [prefs]);

  const setPrefs = useCallback(
    (p: Partial<UserPrefs>) =>
      setPrefsState((old) => {
        const next = { ...old, ...p };
        if (auth.currentUser) saveUserProfile(auth.currentUser, next).catch(() => {});
        return next;
      }),
    [],
  );

  return <Ctx.Provider value={{ user, loading, prefs, setPrefs }}>{children}</Ctx.Provider>;
}

export const useSession = () => useContext(Ctx);
