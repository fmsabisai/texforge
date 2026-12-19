import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useSession } from '../lib/session';
import { getProjectOnce, joinByLink } from '../lib/projects';
import type { Role } from '../lib/types';
import { Spinner } from '../components/ui';

export default function Join() {
  const { projectId = '', token = '' } = useParams();
  const [params] = useSearchParams();
  const { user } = useSession();
  const nav = useNavigate();
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    (async () => {
      const existing = await getProjectOnce(projectId);
      const first = (params.get('role') as Role) || 'viewer';
      const roles: Role[] = first === 'editor' ? ['editor', 'viewer'] : ['viewer', 'editor'];
      for (const role of roles) {
        try {
          await joinByLink(projectId, token, role, user, existing);
          nav(`/project/${projectId}`, { replace: true });
          return;
        } catch {
          /* try the other role */
        }
      }
      setError('This share link is invalid or has been turned off by the project owner.');
    })();
  }, [user, projectId, token, params, nav]);

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
      {error ? (
        <>
          <p className="max-w-md text-slate-700 dark:text-slate-300">{error}</p>
          <Link to="/" className="font-medium text-brand-700">Go to your projects</Link>
        </>
      ) : (
        <>
          <Spinner className="h-8 w-8" />
          <p>Joining project…</p>
        </>
      )}
    </div>
  );
}
