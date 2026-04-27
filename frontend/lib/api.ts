export interface ComplaintPayload {
  name: string
  phone: string
  email?: string
  issue_type: string
  description: string
  location: string
  image_base64?: string
}

export interface ComplaintFileResponse {
  complaint_id: string
}

export interface ChatResponse {
  reply: string
  session_id: string
  metadata?: {
    service_type?: string
    department?: string
    complaint_intent?: boolean
    extracted_info?: Record<string, unknown>
  }
}

export type LocationType = "coordinates" | "address" | "gmaps"

export interface LocationResponse {
  ok: boolean
  location: {
    type: LocationType
    latitude: number | null
    longitude: number | null
    address: string | null
    raw: string
  }
}

export interface PhotoDetection {
  index: number
  geotagged: boolean
  latitude: number | null
  longitude: number | null
}

export interface PhotoUploadResponse {
  ok: boolean
  message: string
  detections: PhotoDetection[]
  issue_confirmed?: boolean
  issue_verification_message?: string
  issue_verification_available?: boolean
}

export interface ChatHistoryItem {
  role: "user" | "assistant"
  content: string
  timestamp?: string
}

export interface ComplaintTrackResponse {
  id: string
  type: string
  description: string
  location: string
  department: string
  status: string
  assigned_date?: string
  last_update: string
  timeline: string[]
}

export interface StatsResponse {
  total: number
  resolved_today: number
  avg_response_hours: number
}

export interface AdminComplaintItem {
  id: string
  type: string
  department: string
  status: string
  created_at: string
}

export interface AdminResponse {
  items: AdminComplaintItem[]
  limit: number
  offset: number
}

const BASE = process.env.NEXT_PUBLIC_PYTHON_BACKEND_URL ?? "http://localhost:5000"

async function getHeaders() {
  const { getAuthToken } = await import("@/lib/supabase")
  const token = await getAuthToken()
  return {
    "Content-Type": "application/json",
    ...(token && { Authorization: `Bearer ${token}` }),
  }
}

async function toJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const text = await response.text()
    throw new Error(text || "Request failed")
  }
  return response.json() as Promise<T>
}

export const api = {
  chat: async (message: string, session_id: string): Promise<ChatResponse> => {
    const headers = await getHeaders()
    return fetch(`${BASE}/api/chat`, {
      method: "POST",
      headers,
      body: JSON.stringify({ message, session_id }),
    }).then((r) => toJson<ChatResponse>(r))
  },

  location: async (session_id: string, location_type: LocationType, value: string): Promise<LocationResponse> => {
    const headers = await getHeaders()
    return fetch(`${BASE}/api/chat/location`, {
      method: "POST",
      headers,
      body: JSON.stringify({ session_id, location_type, value }),
    }).then((r) => toJson<LocationResponse>(r))
  },

  photos: async (session_id: string, photos: string[], issueType: string, requireGeoTags: boolean): Promise<PhotoUploadResponse> => {
    const headers = await getHeaders()
    return fetch(`${BASE}/api/chat/photos`, {
      method: "POST",
      headers,
      body: JSON.stringify({ session_id, photos, issue_type: issueType, require_geo_tags: requireGeoTags }),
    }).then((r) => toJson<PhotoUploadResponse>(r))
  },

  history: async (session_id: string): Promise<ChatHistoryItem[]> => {
    const headers = await getHeaders()
    return fetch(`${BASE}/api/history?session_id=${session_id}`, {
      headers,
    }).then((r) => toJson<ChatHistoryItem[]>(r))
  },

  file: async (payload: ComplaintPayload): Promise<ComplaintFileResponse> => {
    const headers = await getHeaders()
    return fetch(`${BASE}/api/complaints`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    }).then((r) => toJson<ComplaintFileResponse>(r))
  },

  track: async (id: string): Promise<ComplaintTrackResponse> => {
    const headers = await getHeaders()
    return fetch(`${BASE}/api/complaints/${id}`, {
      headers,
    }).then((r) => toJson<ComplaintTrackResponse>(r))
  },

  stats: async (): Promise<StatsResponse> => {
    const headers = await getHeaders()
    return fetch(`${BASE}/api/stats`, {
      headers,
    }).then((r) => toJson<StatsResponse>(r))
  },

  admin: async (): Promise<AdminResponse> => {
    const headers = await getHeaders()
    return fetch(`${BASE}/api/admin/complaints`, {
      headers,
    }).then((r) => toJson<AdminResponse>(r))
  },

  deleteComplaint: async (id: string): Promise<void> => {
    const headers = await getHeaders()
    return fetch(`${BASE}/api/complaints/${id}`, {
      method: "DELETE",
      headers,
    }).then((r) => {
      if (!r.ok) {
        return r.text().then((text) => {
          throw new Error(text || "Failed to delete complaint")
        })
      }
    })
  },

  deleteChatSession: async (session_id: string): Promise<void> => {
    const headers = await getHeaders()
    return fetch(`${BASE}/api/chat/sessions/${session_id}`, {
      method: "DELETE",
      headers,
    }).then((r) => {
      if (!r.ok) {
        return r.text().then((text) => {
          throw new Error(text || "Failed to delete chat session")
        })
      }
    })
  },
}
