import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchCurrentUser, registerRequest, signInRequest, signOutRequest } from '../api'
import AuthContext from './auth-context'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')

  const refreshUser = useCallback(async () => {
    setStatus('loading')
    setError('')
    try {
      const currentUser = await fetchCurrentUser()
      setUser(currentUser)
      setStatus('authenticated')
      return currentUser
    } catch (requestError) {
      if ([401, 403].includes(requestError.response?.status)) {
        setUser(null)
        setStatus('anonymous')
        return null
      }

      setUser(null)
      setStatus('error')
      setError('Не удалось проверить сессию. Проверьте соединение с сервером.')
      return null
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    fetchCurrentUser()
      .then((currentUser) => {
        if (cancelled) return
        setUser(currentUser)
        setStatus('authenticated')
      })
      .catch((requestError) => {
        if (cancelled) return
        if ([401, 403].includes(requestError.response?.status)) {
          setUser(null)
          setStatus('anonymous')
          return
        }

        setUser(null)
        setStatus('error')
        setError('Не удалось проверить сессию. Проверьте соединение с сервером.')
      })

    return () => {
      cancelled = true
    }
  }, [])

  const signIn = useCallback(async (username, password) => {
    await signInRequest(username, password)
    const currentUser = await fetchCurrentUser()
    setUser(currentUser)
    setStatus('authenticated')
    setError('')
    return currentUser
  }, [])

  const signUp = useCallback(async (username, firstName, password, passwordConfirmation) => {
    await registerRequest(username, firstName, password, passwordConfirmation)
    const currentUser = await fetchCurrentUser()
    setUser(currentUser)
    setStatus('authenticated')
    setError('')
    return currentUser
  }, [])

  const signOut = useCallback(async () => {
    await signOutRequest()
    setUser(null)
    setStatus('anonymous')
    setError('')
  }, [])

  const value = useMemo(
    () => ({ user, status, error, signIn, signUp, signOut, refreshUser }),
    [user, status, error, signIn, signUp, signOut, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
