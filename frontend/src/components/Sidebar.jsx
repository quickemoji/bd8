
import { useState } from 'react'
import {
  AudioLines,
  BarChart3,
  CalendarClock,
  Headphones,
  LayoutDashboard,
  ListMusic,
  LogOut,
  MicVocal,
  Music2,
  Radio,
  RadioTower,
  Search,
  Tags,
  UserRound,
} from 'lucide-react'

import { Link, NavLink, useNavigate } from 'react-router-dom'
import { catalogNavigation } from '../catalogs'
import { useAuth } from '../context/useAuth'

const catalogIcons = {
  radio: RadioTower,
  programs: Radio,
  hosts: MicVocal,
  tracks: Music2,
  genres: Tags,
  artists: UserRound,
  listeners: Headphones,
}

const catalogLabels = {
  radio: 'Радиостанции',
  programs: 'Программы',
  hosts: 'Ведущие',
  tracks: 'Треки',
  genres: 'Жанры',
  artists: 'Исполнители',
  listeners: 'Слушатели',
}

export default function Sidebar() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [error, setError] = useState('')

  const handleSignOut = async () => {
    setIsSigningOut(true)
    setError('')

    try {
      await signOut()
      navigate('/login', { replace: true })
    } catch {
      setError('Не удалось завершить сеанс. Попробуйте ещё раз.')
    } finally {
      setIsSigningOut(false)
    }
  }

  return (
    <aside className="sidebar">
      <Link className="brand" to="/" aria-label="Радио — главная">
        <span className="brand-mark">
          <img src="/icon.png" alt="" />
        </span>
        <span>
          <strong>Заряд музыки!</strong>
          <small>РАДИОСТАНЦИЯ</small>
        </span>
      </Link>

      <div className="sidebar-section-label">РАБОЧИЕ РАЗДЕЛЫ</div>

      <nav className="side-nav" aria-label="Основная навигация">
        <NavLink
          to="/"
          end
          className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
        >
          <LayoutDashboard size={18} />
          <span>Главная</span>
        </NavLink>

        <NavLink
          to="/requests"
          className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
        >
          <ListMusic size={18} />
          <span>
            {user.is_admin ? 'Заявки слушателей' : 'Мои заявки'}
          </span>
        </NavLink>

        <NavLink
          to="/search"
          className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
        >
          <Search size={18} />
          <span>Поиск композиций</span>
        </NavLink>

        {user.is_admin && (
          <NavLink
            to="/reports"
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            <BarChart3 size={18} />
            <span>Аналитика и отчёты</span>
          </NavLink>
        )}

        <div className="sidebar-section-label sidebar-catalog-label">
          ЭФИР
        </div>

        <NavLink
          to="/schedules"
          className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
        >
          <CalendarClock size={18} />
          <span>Расписание</span>
        </NavLink>

        <NavLink
          to="/episodes"
          className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
        >
          <AudioLines size={18} />
          <span>Выпуски</span>
        </NavLink>

        <div className="sidebar-section-label sidebar-catalog-label">
          СПРАВОЧНИКИ
        </div>

        {catalogNavigation.map((item) => {
          const Icon = catalogIcons[item.icon] || Music2

          return (
            <NavLink
              key={item.key}
              to={`/catalogs/${item.key}`}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              <Icon size={18} />
              <span>{catalogLabels[item.key] || item.label}</span>
            </NavLink>
          )
        })}
      </nav>

      <div className="sidebar-spacer" />

      <div className="account-card">
        <div className="avatar" aria-hidden="true">
          {(user.listener_name || user.username).slice(0, 1).toUpperCase()}
        </div>

        <div className="account-copy">
          <strong>{user.listener_name || user.username}</strong>
          <span>{user.is_admin ? 'Администратор' : 'Слушатель'}</span>
        </div>
      </div>

      {error && (
        <p className="sidebar-error" role="alert">
          {error}
        </p>
      )}

      <button
        className="logout-button"
        disabled={isSigningOut}
        onClick={handleSignOut}
        type="button"
      >
        <LogOut size={18} />
        <span>{isSigningOut ? 'Выходим…' : 'Выйти'}</span>
      </button>
    </aside>
  )
}
