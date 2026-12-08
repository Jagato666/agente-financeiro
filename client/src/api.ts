const rawBaseUrl =
  typeof import.meta.env.VITE_API_URL === 'string'
    ? import.meta.env.VITE_API_URL.trim()
    : ''

export const API_BASE_URL = rawBaseUrl.replace(/\/+$/, '')

export function apiUrl(path: string): string {
  if (!API_BASE_URL || !path.startsWith('/api/')) {
    return path
  }

  return `${API_BASE_URL}${path}`
}

let interceptorInstalled = false

/**
 * Redireciona automaticamente todas as chamadas fetch('/api/...') para
 * VITE_API_URL quando o frontend está hospedado em outro domínio
 * (ex.: GitHub Pages conectando ao backend no Render).
 */
export function installApiFetchInterceptor() {
  if (interceptorInstalled || !API_BASE_URL) {
    return
  }

  interceptorInstalled = true
  const originalFetch = window.fetch.bind(window)

  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      return originalFetch(apiUrl(input), {
        credentials: 'include',
        ...init,
      })
    }

    if (input instanceof URL && input.pathname.startsWith('/api/')) {
      return originalFetch(apiUrl(`${input.pathname}${input.search}`), {
        credentials: 'include',
        ...init,
      })
    }

    return originalFetch(input, init)
  }
}
