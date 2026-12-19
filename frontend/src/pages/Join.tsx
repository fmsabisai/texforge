import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useSession } from '../lib/session';
import { getProjectOnce, joinByLink } from '../lib/projects';
import type { Role } from '../lib/types';
import { Spinner, UnamLogo } from '../components/ui';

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
    <div className="flex h-full flex-col items-center justify-center gap-4 border-t-4 border-unam-red p-6 text-center">
      <UnamLogo className="h-20" />
      {error ? (
        <>
          <p className="tf-eyebrow mt-4">Share link</p>
          <p className="max-w-md font-display text-2xl font-bold">{error}</p>
          <Link to="/" className="tf-link mt-2 font-semibold">← Go to your projects</Link>
        </>
      ) : (
        <>
          <p className="tf-eyebrow mt-4">Share link</p>
          <p className="flex items-center gap-3 font-display text-2xl font-bold"><Spinner className="h-5 w-5" /> Joining the project…</p>
        </>
      )}
    </div>
  );
}
