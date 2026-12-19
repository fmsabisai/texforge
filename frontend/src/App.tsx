import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useSession } from './lib/session';
import { Spinner } from './components/ui';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Download from './pages/Download';
import Join from './pages/Join';
import InstallBanner from './components/InstallBanner';

const Editor = lazy(() => import('./pages/Editor'));

function Protected({ children }: { children: JSX.Element }) {
  const { user, loading } = useSession();
  const loc = useLocation();
  if (loading) return <FullSpinner />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  return children;
}

const FullSpinner = () => (
  <div className="flex h-full items-center justify-center"><Spinner className="h-8 w-8" /></div>
);

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/download" element={<Download />} />
        <Route path="/" element={<Protected><Dashboard /></Protected>} />
        <Route path="/join/:projectId/:token" element={<Protected><Join /></Protected>} />
        <Route
          path="/project/:projectId"
          element={<Protected><Suspense fallback={<FullSpinner />}><Editor /></Suspense></Protected>}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <InstallBanner />
    </>
  );
}
