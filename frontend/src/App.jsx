import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import Sidebar from './components/Sidebar'
import ProtectedRoute from './components/ProtectedRoute'
import CatalogPage from './pages/CatalogPage'
import LoginPage from './pages/Login'
import { EpisodesPage, SchedulesPage } from './pages/ProgramDataPages'
import { EpisodeDetailPage, TrackRelationshipsPage } from './pages/RelationshipPages'
import ReportsPage from './pages/Reports'
import RequestsAdminPage from './pages/RequestsAdmin'
import SongRequestsPage from './pages/SongRequests'
import TrackSearchPage from './pages/TrackSearchPage'
import { useAuth } from './context/useAuth'
import './App.css'

function ApplicationLayout() {
  const { pathname } = useLocation()

  return (
    <div className="app-shell">
      <Sidebar />
      <main className="main-content">
        <Outlet />
        {pathname !== '/' && (
          <footer className="page-footer">
            <span>Заряд музыки! ⚡ РАДИОСТАНЦИЯ</span>
            <span>C 2026 года!</span>
          </footer>
        )}
      </main>
    </div>
  )
}

function OverviewPage() {
  const { user } = useAuth()
  const displayName = user.listener_name || user.username

  return (
    <section className="page-content overview-page">
      <h1 className="overview-greeting">Здравствуйте, {displayName}</h1>
    </section>
  )
}

function RequestsPage() {
  const { user } = useAuth()
  return user.is_admin ? <RequestsAdminPage /> : <SongRequestsPage />
}

function AdminReportsRoute() {
  const { user } = useAuth()
  return user.is_admin ? <ReportsPage /> : <Navigate to="/" replace />
}

function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<ApplicationLayout />}>
          <Route index element={<OverviewPage />} />
          <Route path="search" element={<TrackSearchPage />} />
          <Route path="requests" element={<RequestsPage />} />
          <Route path="reports" element={<AdminReportsRoute />} />
          <Route path="schedules" element={<SchedulesPage />} />
          <Route path="schedules/:scheduleId/episodes" element={<EpisodesPage />} />
          <Route path="episodes" element={<EpisodesPage />} />
          <Route path="episodes/:episodeId" element={<EpisodeDetailPage />} />
          <Route path="tracks/:trackId/relationships" element={<TrackRelationshipsPage />} />
          <Route path="catalogs/:catalogKey" element={<CatalogPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
