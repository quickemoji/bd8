import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth'

export default function ProtectedRoute({ adminOnly = false, children }) {
  const { user, status, error, refreshUser } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return (
      <main className="route-state" aria-live="polite">
        <span className="loading-mark" aria-hidden="true" />
        <p>Проверяем сессию…</p>
      </main>
    )
  }

  if (status === 'error') {
    return (
      <main className="route-state">
        <div className="state-card">
          <p role="alert">{error}</p>
          <button className="button button-secondary" onClick={refreshUser} type="button">
            Повторить
          </button>
        </div>
      </main>
    )
  }

  if (status !== 'authenticated' || !user) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (adminOnly && !user.is_admin) {
    return <Navigate to="/" replace />
  }

  return children || <Outlet />
}
