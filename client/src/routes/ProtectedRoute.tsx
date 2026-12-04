import { Loader2 } from 'lucide-react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext';

function FullScreenSpinner() {
  return (
    <div
      role="status"
      className="flex min-h-screen items-center justify-center bg-page text-text-body"
    >
      <Loader2 className="mr-2 animate-spin" size={20} aria-hidden="true" />
      Loading…
    </div>
  );
}

/** Renders child routes only for a signed-in user; otherwise sends them to /login. */
export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <FullScreenSpinner />;
  if (status === 'unauthenticated') {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <Outlet />;
}

/**
 * Login/Register are for signed-out users; a signed-in user goes to the app —
 * back to the page they originally asked for (set by ProtectedRoute) if any.
 * This is the single place that redirects after sign-in, so it cannot race
 * with the form's own navigation.
 */
export function PublicOnlyRoute() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullScreenSpinner />;
  if (status === 'authenticated') {
    const from = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from;
    const target =
      from?.pathname && from.pathname !== '/login' ? `${from.pathname}${from.search ?? ''}` : '/';
    return <Navigate to={target} replace />;
  }
  return <Outlet />;
}
