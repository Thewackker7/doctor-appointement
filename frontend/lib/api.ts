const API = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8081').replace(/\/$/, '')

export async function api<T>(path: string, options: { token?: string; method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    method: options.method || 'GET',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    cache: 'no-store',
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.detail || 'Could not reach CareQueue. Please try again.')
  return result as T
}

export function connectQueue(doctorId: string, day: string, token: string, onUpdate: () => void) {
  let stopped = false
  let socket: WebSocket | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let retries = 0
  const connect = () => {
    if (stopped) return
    const url = API.replace(/^http/, 'ws') + `/ws/queue/${doctorId}?day=${day}&token=${encodeURIComponent(token)}`
    socket = new WebSocket(url)
    socket.onopen = () => { retries = 0; onUpdate() }
    socket.onmessage = () => onUpdate()
    socket.onclose = () => {
      if (!stopped) timer = setTimeout(connect, Math.min(1000 * 2 ** retries++, 15000))
    }
    socket.onerror = () => socket?.close()
  }
  connect()
  return () => { stopped = true; if (timer) clearTimeout(timer); socket?.close() }
}
