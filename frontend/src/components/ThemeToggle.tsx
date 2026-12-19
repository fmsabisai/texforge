import { useSession } from '../lib/session';
import { IconButton } from './ui';

const ORDER = ['light', 'dark', 'system'] as const;
const ICON = { light: '☀', dark: '☾', system: '🖥' };

export default function ThemeToggle() {
  const { prefs, setPrefs } = useSession();
  const next = ORDER[(ORDER.indexOf(prefs.theme) + 1) % ORDER.length];
  return (
    <IconButton title={`Theme: ${prefs.theme} (switch to ${next})`} onClick={() => setPrefs({ theme: next })}>
      {ICON[prefs.theme]}
    </IconButton>
  );
}
