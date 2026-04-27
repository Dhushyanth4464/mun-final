"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { api, ChatHistoryItem, ChatResponse, LocationType, PhotoUploadResponse } from "@/lib/api"

type Role = "user" | "assistant"

interface ChatMessage {
  id?: string
  role: Role
  content: string
  timestamp?: string
  metadata?: {
    department?: string
  }
}

interface SessionItem {
  id: string
  label: string
}

type ReportIssueType = "Pothole on Road" | "Garbage Dumping" | "Water Leakage" | "Traffic Congestion"

export function ChatWindow() {
  const [sessionId, setSessionId] = useState("")
  const [history, setHistory] = useState<ChatMessage[]>([])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)
  const [error, setError] = useState("")
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sessions, setSessions] = useState<SessionItem[]>([])
  const [complaintFlowActive, setComplaintFlowActive] = useState(false)
  const [issueTypeSelected, setIssueTypeSelected] = useState<ReportIssueType | null>(null)
  const [locationType, setLocationType] = useState<LocationType | null>(null)
  const [locationInput, setLocationInput] = useState("")
  const [locationCaptured, setLocationCaptured] = useState(false)
  const [usedDeviceLocation, setUsedDeviceLocation] = useState(false)
  const [geoLoading, setGeoLoading] = useState(false)
  const [pendingPhotos, setPendingPhotos] = useState<File[]>([])
  const [photoUploadLoading, setPhotoUploadLoading] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  function resetFlowState() {
    setComplaintFlowActive(false)
    setIssueTypeSelected(null)
    setLocationCaptured(false)
    setLocationType(null)
    setLocationInput("")
    setUsedDeviceLocation(false)
    setPendingPhotos([])
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  function loadSessions(): SessionItem[] {
    try {
      const raw = localStorage.getItem("municipal_sessions")
      if (!raw) return []
      const parsed = JSON.parse(raw) as SessionItem[]
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  function saveSessions(nextSessions: SessionItem[]) {
    localStorage.setItem("municipal_sessions", JSON.stringify(nextSessions))
    setSessions(nextSessions)
  }

  function ensureSessionExists(id: string) {
    const existing = loadSessions()
    if (existing.some((session) => session.id === id)) {
      setSessions(existing)
      return
    }
    const next = [{ id, label: `Session ${existing.length + 1}` }, ...existing].slice(0, 20)
    saveSessions(next)
  }

  function startNewSession() {
    const id = crypto.randomUUID()
    localStorage.setItem("municipal_session_id", id)
    setSessionId(id)
    setHistory([])
    resetFlowState()
    const existing = loadSessions()
    const next = [{ id, label: `Session ${existing.length + 1}` }, ...existing].slice(0, 20)
    saveSessions(next)
    setSidebarOpen(false)
  }

  async function deleteSession(sessionToDelete: string) {
    const current = sessionId
    const existing = loadSessions().filter((session) => session.id !== sessionToDelete)
    saveSessions(existing)

    if (current === sessionToDelete) {
      if (existing.length > 0) {
        const next = existing[0].id
        localStorage.setItem("municipal_session_id", next)
        setSessionId(next)
      } else {
        const next = crypto.randomUUID()
        localStorage.setItem("municipal_session_id", next)
        setSessionId(next)
        saveSessions([{ id: next, label: "Session 1" }])
      }
      setHistory([])
      resetFlowState()
    }

    try {
      await api.deleteChatSession(sessionToDelete)
    } catch {
      // ignore deletion failure for session cleanup
    }
  }

  useEffect(() => {
    const existing = localStorage.getItem("municipal_session_id")
    const id = existing || crypto.randomUUID()
    localStorage.setItem("municipal_session_id", id)
    setSessionId(id)
    ensureSessionExists(id)
  }, [])

  useEffect(() => {
    if (!sessionId) return
    setInitialLoading(true)
    api
      .history(sessionId)
      .then((items: ChatHistoryItem[]) => {
        setHistory(items)
        setError("")
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setInitialLoading(false))
  }, [sessionId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [history, loading])

  async function streamAssistantReply(content: string, department?: string) {
    const assistantId = crypto.randomUUID()
    setHistory((prev) => [
      ...prev,
      {
        id: assistantId,
        role: "assistant",
        content: "",
        timestamp: new Date().toISOString(),
        metadata: { department },
      },
    ])

    for (let i = 1; i <= content.length; i++) {
      await new Promise((resolve) => setTimeout(resolve, 12))
      setHistory((prev) => {
        return prev.map((msg) =>
          msg.id === assistantId
            ? {
                ...msg,
                content: content.slice(0, i),
              }
            : msg
        )
      })
    }
  }

  async function appendAssistant(content: string) {
    await streamAssistantReply(content)
  }

  async function handleLocationSubmit() {
    if (!sessionId || !locationType || !locationInput.trim() || loading) return
    setLoading(true)
    setError("")
    const value = locationInput.trim()

    setHistory((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: "user",
        content: `${locationType.toUpperCase()}: ${value}`,
        timestamp: new Date().toISOString(),
      },
    ])

    try {
      const response = await api.location(sessionId, locationType, value)
      const location = response.location
      if (location.latitude !== null && location.longitude !== null) {
        await appendAssistant(
          `Location detected: ${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}. Please upload 1 to 5 geo-tagged photos using the upload box below.`
        )
      } else {
        await appendAssistant("Address captured. Please upload 1 to 5 geo-tagged photos using the upload box below.")
      }
      setLocationCaptured(true)
      setLocationInput("")
      setUsedDeviceLocation(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to detect location")
    } finally {
      setLoading(false)
    }
  }

  async function handleIssueTypeSelect(type: ReportIssueType) {
    setIssueTypeSelected(type)
    setHistory((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role: "user",
        content: `Issue Type: ${type}`,
        timestamp: new Date().toISOString(),
      },
    ])
    await appendAssistant(
      "Now choose location method: 1) Use Current Device Location (if you are at the issue spot), 2) Coordinates, 3) Written Address, or 4) GMaps Link."
    )
  }

  async function handleUseCurrentLocation() {
    if (!sessionId || loading || geoLoading) return
    setGeoLoading(true)
    setError("")

    if (!navigator.geolocation) {
      setError("Geolocation is not supported on this device/browser. Please enter location manually.")
      setGeoLoading(false)
      return
    }

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const latitude = position.coords.latitude
        const longitude = position.coords.longitude
        const value = `${latitude}, ${longitude}`

        setHistory((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: "user",
            content: `CURRENT LOCATION: ${value}`,
            timestamp: new Date().toISOString(),
          },
        ])

        try {
          const response = await api.location(sessionId, "coordinates", value)
          const location = response.location
          await appendAssistant(
            `Location detected from your device: ${location.latitude?.toFixed(6)}, ${location.longitude?.toFixed(6)}. Please upload 1 to 5 photos using the upload box below.`
          )
          setLocationCaptured(true)
          setUsedDeviceLocation(true)
        } catch (err) {
          setError(err instanceof Error ? err.message : "Failed to detect location from your device")
        } finally {
          setGeoLoading(false)
        }
      },
      () => {
        setError("Location access denied/unavailable. Please use Coordinates, Written Address, or GMaps Link.")
        setGeoLoading(false)
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    )
  }

  async function handlePhotoUpload() {
    if (!sessionId || !locationCaptured || !issueTypeSelected || pendingPhotos.length < 1 || pendingPhotos.length > 5 || photoUploadLoading) return

    setPhotoUploadLoading(true)
    setError("")

    try {
      const photoBase64List = await Promise.all(
        pendingPhotos.map(
          (file) =>
            new Promise<string>((resolve, reject) => {
              const reader = new FileReader()
              reader.onload = () => {
                if (typeof reader.result === "string") resolve(reader.result)
                else reject(new Error("Failed to read image"))
              }
              reader.onerror = () => reject(new Error("Failed to read image"))
              reader.readAsDataURL(file)
            })
        )
      )

      const result: PhotoUploadResponse = await api.photos(sessionId, photoBase64List, issueTypeSelected, !usedDeviceLocation)
      if (!result.ok) {
        await appendAssistant(result.message)
        setError(result.message)
        return
      }

      if (!usedDeviceLocation) {
        const detected = result.detections
          .map((item) => `Photo ${item.index + 1}: ${item.latitude?.toFixed(6)}, ${item.longitude?.toFixed(6)}`)
          .join(" | ")
        await appendAssistant(`Geotag verified. Detected locations: ${detected}`)
      }
      
      if (result.issue_confirmed) {
        await appendAssistant("Issue has been confirmed and registered.")
      } else if (result.issue_verification_message) {
        if (result.issue_verification_available === false) {
          await appendAssistant(
            "Issue verification is currently unavailable, but your photo has been accepted for review."
          )
        } else {
          await appendAssistant(result.issue_verification_message)
        }
      }
      
      await appendAssistant("Thank you for reporting an issue, we appreciate it.")
      setPendingPhotos([])
      resetFlowState()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Photo upload failed")
    } finally {
      setPhotoUploadLoading(false)
    }
  }

  async function sendMessage() {
    if (!input.trim() || !sessionId || loading) return
    const message = input.trim()
    setInput("")
    setLoading(true)
    setError("")
    setHistory((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", content: message, timestamp: new Date().toISOString() },
    ])
    try {
      const response: ChatResponse = await api.chat(message, sessionId)
      await streamAssistantReply(response.reply, response?.metadata?.department)

      const serviceType = response?.metadata?.service_type?.toLowerCase()
      const complaintIntent = Boolean(response?.metadata?.complaint_intent)
      if ((complaintIntent || (serviceType && serviceType !== "other")) && !complaintFlowActive && !locationCaptured) {
        setComplaintFlowActive(true)
        await appendAssistant(
          "Please select issue type first: 1) Pothole on Road, 2) Garbage Dumping, 3) Water Leakage, 4) Traffic Congestion."
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message")
    } finally {
      setLoading(false)
    }
  }

  const visibleSessions = useMemo(() => {
    return sessions.length > 0 ? sessions : [{ id: sessionId || "current", label: "Current Session" }]
  }, [sessions, sessionId])

  return (
    <div className="card flex h-[calc(100vh-7rem)] overflow-hidden">
      <aside className={`border-r border-[var(--border)] bg-[var(--bg-surface)] p-3 ${sidebarOpen ? "block w-56" : "hidden w-56"} md:block`}>
        <p className="mb-3 text-xs uppercase tracking-wide text-[var(--text-muted)]">Sessions</p>
        <button type="button" className="mb-3 button-primary w-full text-xs" onClick={startNewSession}>
          + New Session
        </button>
        <div className="space-y-2">
          {visibleSessions.map((s) => (
            <div key={s.id} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem("municipal_session_id", s.id)
                  setSessionId(s.id)
                  setHistory([])
                  resetFlowState()
                  setSidebarOpen(false)
                }}
                className={`flex-1 rounded-lg border px-3 py-2 text-left text-xs font-[var(--font-dm-mono)] ${
                  s.id === sessionId ? "border-[var(--accent)] text-[var(--accent)]" : "border-[var(--border)] text-[var(--text-muted)]"
                }`}
              >
                {s.label}
              </button>
              <button
                type="button"
                onClick={() => deleteSession(s.id)}
                className="rounded-lg border border-[var(--danger)] px-2 py-2 text-[var(--danger)] text-[10px]"
                aria-label={`Delete session ${s.label}`}
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      </aside>

      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-2 md:hidden">
          <button className="button-primary text-sm" onClick={() => setSidebarOpen((v) => !v)}>
            History
          </button>
          <span className="text-xs text-[var(--text-muted)]">AI Assistant</span>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {initialLoading && <div className="skeleton h-16 w-full" />}
          {history.map((msg, index) => (
            <div key={`${msg.role}-${index}`} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[80%] rounded-xl border px-3 py-2 text-sm ${
                  msg.role === "user"
                    ? "border-[var(--accent)] bg-[var(--accent-dim)]"
                    : "border-[var(--border)] bg-[var(--bg-card)]"
                }`}
              >
                <p>{msg.content}</p>
                {msg.role === "assistant" && msg.metadata?.department && (
                  <span className="mt-2 inline-block rounded-full border border-[var(--border)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                    {msg.metadata.department}
                  </span>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] px-3 py-2">
                <div className="flex items-center gap-1">
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--text-muted)] [animation-delay:0ms]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--text-muted)] [animation-delay:120ms]" />
                  <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--text-muted)] [animation-delay:240ms]" />
                </div>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="border-t border-[var(--border)] p-3">
          {error && <p className="mb-2 text-xs text-[var(--danger)]">{error}</p>}

          {complaintFlowActive && !issueTypeSelected && (
            <div className="mb-3 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3">
              <p className="mb-2 text-xs text-[var(--text-muted)]">Choose issue type (required)</p>
              <div className="space-y-2">
                {[
                  "Pothole on Road",
                  "Garbage Dumping",
                  "Water Leakage",
                  "Traffic Congestion",
                ].map((item, index) => (
                  <label key={item} className="flex items-center gap-2 cursor-pointer rounded-lg border border-[var(--border)] px-3 py-2 hover:border-[var(--accent)] hover:bg-[var(--bg-card)]">
                    <input
                      type="radio"
                      name="issue-type"
                      value={item}
                      onChange={() => void handleIssueTypeSelect(item as ReportIssueType)}
                      className="cursor-pointer"
                    />
                    <span className="text-xs text-[var(--text-muted)] flex-1">
                      {index + 1}. {item}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {complaintFlowActive && issueTypeSelected && !locationCaptured && (
            <div className="mb-3 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3">
              <p className="mb-2 text-xs text-[var(--text-muted)]">Choose location format (required)</p>
              <div className="mb-2">
                <button
                  type="button"
                  className="button-primary text-xs"
                  onClick={() => void handleUseCurrentLocation()}
                  disabled={geoLoading}
                >
                  {geoLoading ? "Detecting..." : "Use Current Device Location"}
                </button>
              </div>
              <div className="mb-2 flex flex-wrap gap-2">
                {[
                  { key: "coordinates", label: "Coordinates" },
                  { key: "address", label: "Written Address" },
                  { key: "gmaps", label: "GMaps Link" },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setLocationType(item.key as LocationType)}
                    className={`rounded-lg border px-3 py-1 text-xs ${
                      locationType === item.key ? "border-[var(--accent)] text-[var(--accent)]" : "border-[var(--border)] text-[var(--text-muted)]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {locationType && (
                <div className="flex items-center gap-2">
                  <input
                    className="input"
                    placeholder={
                      locationType === "coordinates"
                        ? "12.824737, 80.045945"
                        : locationType === "gmaps"
                        ? "https://maps.app.goo.gl/..."
                        : "Enter full written address"
                    }
                    value={locationInput}
                    onChange={(e) => setLocationInput(e.target.value)}
                  />
                  <button type="button" className="button-primary text-sm" onClick={() => void handleLocationSubmit()}>
                    Submit
                  </button>
                </div>
              )}
            </div>
          )}

          {complaintFlowActive && locationCaptured && (
            <div className="mb-3 rounded-xl border border-[var(--border)] bg-[var(--bg-surface)] p-3">
              <p className="mb-2 text-xs text-[var(--text-muted)]">Attach 1 to 5 geo-tagged photos (required)</p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="input max-w-md"
                  onChange={(e) => setPendingPhotos(Array.from(e.target.files || []).slice(0, 5))}
                />
                <button
                  type="button"
                  className="button-primary text-sm"
                  disabled={pendingPhotos.length < 1 || pendingPhotos.length > 5 || photoUploadLoading}
                  onClick={() => void handlePhotoUpload()}
                >
                  {photoUploadLoading ? "Uploading..." : "Upload Photos"}
                </button>
              </div>
              {pendingPhotos.length > 0 && (
                <p className="mt-2 text-xs text-[var(--text-muted)]">Selected: {pendingPhotos.length} photo(s)</p>
              )}
            </div>
          )}

          <div className="flex items-center gap-2">
            <input
              className="input"
              placeholder="Describe your issue..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void sendMessage()
              }}
            />
            <button className="button-primary h-10 px-4" onClick={() => void sendMessage()}>
              ➤
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
