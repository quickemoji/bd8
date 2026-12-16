import { useState } from 'react'
import { AudioLines, ArrowRight, LockKeyhole, UserRound } from 'lucide-react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth'

export default function LoginPage() {
  const { signIn, signUp, status, error: sessionError } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [isRegistering, setIsRegistering] = useState(false)
  const [username, setUsername] = useState('')
  const [firstName, setFirstName] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  if (status === 'loading') {
    return (
      <main className="route-state" aria-live="polite">
        <span className="loading-mark" aria-hidden="true" />
        <p>Проверяем сессию…</p>
      </main>
    )
  }

  if (status === 'authenticated') {
    return <Navigate to="/" replace />
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setFormError('')
    setIsSubmitting(true)
    try {
      if (isRegistering) {
        await signUp(username, firstName, password, passwordConfirmation)
      } else {
        await signIn(username, password)
      }
      const destination = location.state?.from?.pathname || '/'
      navigate(destination, { replace: true })
    } catch (requestError) {
      const responseData = requestError.response?.data
      const validationMessage = Object.values(responseData || {})
        .flat()
        .find((message) => typeof message === 'string')
      setFormError(
        responseData?.detail ||
          validationMessage ||
          (isRegistering
            ? 'Не удалось создать аккаунт. Проверьте данные и соединение.'
            : 'Не удалось войти. Проверьте данные и соединение.'),
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const toggleMode = () => {
    setIsRegistering((registering) => !registering)
    setFormError('')
    setFirstName('')
    setPassword('')
    setPasswordConfirmation('')
  }

  return (
    <main className="login-page">
      <section className="login-panel" aria-labelledby="login-title">
        <div className="login-brand">
          <span className="brand-mark">
            <img src="/icon.png" alt="" />
          </span>
          <span>
            <strong>Заряд музыки!</strong>
            <small>РАДИОСТАНЦИЯ</small>
          </span>
        </div>

        <div className="login-heading">
          <h1 id="login-title">{isRegistering ? 'Создать аккаунт' : 'С возвращением'}</h1>
          <p>
            {isRegistering
              ? 'Зарегистрируйтесь, чтобы отправлять музыкальные заявки.'
              : 'Войдите, чтобы продолжить.'}
          </p>
        </div>

        {(formError || (status === 'error' && sessionError)) && (
          <div className="form-alert" role="alert">
            {formError || sessionError}
          </div>
        )}

        <form className="login-form" onSubmit={handleSubmit}>
          <label htmlFor="username">Логин</label>
          <div className="input-wrap">
            <UserRound size={18} aria-hidden="true" />
            <input
              autoComplete="username"
              autoFocus={!isRegistering}
              id="username"
              name="username"
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Введите логин"
              required
              value={username}
            />
          </div>

          {isRegistering && (
            <>
              <label htmlFor="first-name">Имя пользователя</label>
              <div className="input-wrap">
                <UserRound size={18} aria-hidden="true" />
                <input
                  autoComplete="given-name"
                  autoFocus
                  id="first-name"
                  maxLength={150}
                  name="first_name"
                  onChange={(event) => setFirstName(event.target.value)}
                  placeholder="Введите ваше имя"
                  required
                  value={firstName}
                />
              </div>
            </>
          )}

          <label htmlFor="password">Пароль</label>
          <div className="input-wrap">
            <LockKeyhole size={18} aria-hidden="true" />
            <input
              autoComplete={isRegistering ? 'new-password' : 'current-password'}
              id="password"
              name="password"
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Введите пароль"
              required
              type="password"
              value={password}
            />
          </div>

          {isRegistering && (
            <>
              <label htmlFor="password-confirmation">Повторите пароль</label>
              <div className="input-wrap">
                <LockKeyhole size={18} aria-hidden="true" />
                <input
                  autoComplete="new-password"
                  id="password-confirmation"
                  name="password-confirmation"
                  onChange={(event) => setPasswordConfirmation(event.target.value)}
                  placeholder="Введите пароль ещё раз"
                  required
                  type="password"
                  value={passwordConfirmation}
                />
              </div>
            </>
          )}

          <button className="button button-primary login-submit" disabled={isSubmitting} type="submit">
            <span>
              {isSubmitting
                ? isRegistering
                  ? 'Создаём аккаунт…'
                  : 'Выполняется вход…'
                : isRegistering
                  ? 'Зарегистрироваться'
                  : 'Войти в систему'}
            </span>
            {!isSubmitting && <ArrowRight size={18} />}
          </button>
        </form>

        <p className="login-switch">
          {isRegistering ? 'Уже есть аккаунт?' : 'Впервые здесь?'}
          <button disabled={isSubmitting} onClick={toggleMode} type="button">
            {isRegistering ? 'Войти' : 'Зарегистрироваться'}
          </button>
        </p>
      </section>
    </main>
  )
}
