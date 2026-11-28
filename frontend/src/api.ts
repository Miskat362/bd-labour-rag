import { Citation, HealthStatus } from './types'

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

export interface ChatApiResponse {
  answer: string
  citations: Citation[]
  masked_pii: string[]
}

export async function fetchHealth(): Promise<HealthStatus> {
  const response = await fetch(`${API_BASE}/api/health`)
  if (!response.ok) {
    throw new Error(`Health check failed (${response.status})`)
  }
  return response.json() as Promise<HealthStatus>
}

export async function sendChatQuery(
  question: string,
  translateToBangla: boolean,
  topK = 4,
): Promise<ChatApiResponse> {
  const response = await fetch(`${API_BASE}/api/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      question,
      top_k: topK,
      translate_to_bangla: translateToBangla,
    }),
  })

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`
    try {
      const errBody = (await response.json()) as { detail?: string }
      if (errBody.detail) {
        message = errBody.detail
      }
    } catch {
      // Keep fallback status message when response body is non-JSON
    }
    throw new Error(message)
  }

  return response.json() as Promise<ChatApiResponse>
}
