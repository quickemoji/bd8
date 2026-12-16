
import axios from 'axios'

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  withXSRFToken: true,
  xsrfCookieName: 'csrftoken',
  xsrfHeaderName: 'X-CSRFToken',
})

export async function fetchCsrfCookie() {
  await api.get('/auth/csrf/')
}

export async function fetchCurrentUser() {
  const { data } = await api.get('/auth/me/')
  return data
}

export async function fetchSongRequests(params = {}) {
  const { data } = await api.get('/song-requests/', { params })
  return data
}

export async function fetchReport(endpoint, params) {
  const { data } = await api.get(`/reports/${endpoint}/`, { params })
  return data
}

// Обновление материализованного представления рейтинга жанров
export async function refreshGenreRating() {
  await fetchCsrfCookie()
  const { data } = await api.post('/reports/genre-details/refresh/', {})
  return data
}

export async function fetchTrackSearch(params) {
  const { data } = await api.get('/search/tracks/', { params })
  return data
}

export async function createSongRequest(values) {
  await fetchCsrfCookie()
  const { data } = await api.post('/song-requests/', values)
  return data
}

export async function cancelSongRequest(id) {
  await fetchCsrfCookie()
  const { data } = await api.post(`/song-requests/${id}/cancel/`, {})
  return data
}

export async function processSongRequest(id) {
  await fetchCsrfCookie()
  const { data } = await api.post(`/song-requests/${id}/process/`, {})
  return data
}

export async function rejectSongRequest(id) {
  await fetchCsrfCookie()
  const { data } = await api.post(`/song-requests/${id}/reject/`, {})
  return data
}

export async function completeSongRequest(id) {
  await fetchCsrfCookie()
  const { data } = await api.post(`/song-requests/${id}/complete/`, {})
  return data
}

export async function searchSongRequestCatalog(endpoint, search, filters = {}) {
  const { data } = await api.get(`/catalogs/${endpoint}/`, {
    params: { page: 1, search, ...filters },
  })
  return data
}

export async function fetchCatalog(endpoint, page = 1) {
  const { data } = await api.get(`/catalogs/${endpoint}/`, { params: { page } })
  return data
}

export async function fetchResourcePage(endpoint, page = 1, search = '') {
  const params = { page }
  if (search) params.search = search
  const { data } = await api.get(`/${endpoint}/`, { params })
  return data
}

export async function fetchResourceRecord(endpoint, id) {
  const { data } = await api.get(`/${endpoint}/${id}/`)
  return data
}

export async function createResourceRecord(endpoint, values) {
  const { data } = await api.post(`/${endpoint}/`, values)
  return data
}

export async function updateResourceRecord(endpoint, id, values) {
  const { data } = await api.patch(`/${endpoint}/${id}/`, values)
  return data
}

export async function deleteResourceRecord(endpoint, id) {
  await api.delete(`/${endpoint}/${id}/`)
}

export async function fetchRelationshipSet(resource, id, relation) {
  const { data } = await api.get(`/${resource}/${id}/${relation}/`)
  return data
}

export async function replaceRelationshipSet(resource, id, relation, values) {
  const { data } = await api.put(`/${resource}/${id}/${relation}/`, values)
  return data
}

export async function searchCatalogRecords(endpoint, search) {
  const { data } = await api.get(`/catalogs/${endpoint}/`, {
    params: { search, page: 1 },
  })
  return data
}

export async function createCatalogRecord(endpoint, values) {
  const { data } = await api.post(`/catalogs/${endpoint}/`, values)
  return data
}

export async function updateCatalogRecord(endpoint, id, values) {
  const { data } = await api.patch(`/catalogs/${endpoint}/${id}/`, values)
  return data
}

export async function deleteCatalogRecord(endpoint, id) {
  await api.delete(`/catalogs/${endpoint}/${id}/`)
}

export async function signInRequest(username, password) {
  await fetchCsrfCookie()
  return api.post('/auth/login/', { username, password })
}

export async function registerRequest(username, firstName, password, passwordConfirmation) {
  await fetchCsrfCookie()
  return api.post('/auth/register/', {
    username,
    first_name: firstName,
    password1: password,
    password2: passwordConfirmation,
  })
}

export async function signOutRequest() {
  await fetchCsrfCookie()
  return api.post('/auth/logout/')
}

export async function fetchActiveMusicPrograms(params = {}) {
  const { data } = await api.get('/views/active-music-programs/', { params })
  return data
}

export async function fetchRequestsPrograms(page = 1) {
  const { data } = await api.get('/views/requests-programs/', {
    params: { page },
  })
  return data
}

export default api
