"use client"

import { useState } from "react"
import { api } from "@/lib/api"

const statuses = ["Submitted", "Assigned", "In Progress", "Resolved"]

export default function TrackPage() {
  const [id, setId] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [data, setData] = useState<any>(null)

  async function handleSearch() {
    if (!id.trim()) return
    setLoading(true)
    setError("")
    try {
      const response = await api.track(id.trim())
      setData(response)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lookup failed")
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  const currentIndex = data ? statuses.findIndex((s) => s.toLowerCase() === String(data.status || "").toLowerCase()) : -1

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl font-semibold">Track Complaint</h1>
      <div className="card p-4">
        <div className="flex gap-2">
          <input className="input" value={id} placeholder="Enter complaint ID" onChange={(e) => setId(e.target.value)} />
          <button className="button-primary" onClick={() => void handleSearch()}>
            Search
          </button>
        </div>
        {error && <p className="mt-3 text-sm text-[var(--danger)]">{error}</p>}
      </div>

      {loading && <div className="skeleton h-40" />}

      {data && (
        <div className="card p-5">
          <div className="mb-4 space-y-1 text-sm">
            <p>
              <span className="text-[var(--text-muted)]">Department:</span> {data.department}
            </p>
            <p>
              <span className="text-[var(--text-muted)]">Assigned Date:</span> {data.assigned_date || "Pending"}
            </p>
            <p>
              <span className="text-[var(--text-muted)]">Last Update:</span> {data.last_update}
            </p>
          </div>
          <div className="space-y-2">
            {statuses.map((status, index) => (
              <div key={status} className="flex items-center gap-3">
                <span
                  className={`h-3 w-3 rounded-full border ${
                    index <= currentIndex ? "border-[var(--accent)] bg-[var(--accent)]" : "border-[var(--border)]"
                  }`}
                />
                <p className={`text-sm ${index <= currentIndex ? "text-[var(--text)]" : "text-[var(--text-muted)]"}`}>{status}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
