"use client"

import { useEffect, useMemo, useState } from "react"
import { api } from "@/lib/api"

type StatusFilter = "All" | "Open" | "Resolved"

interface ComplaintRow {
  id: string
  type: string
  department: string
  status: string
  created_at: string
}

export default function AdminPage() {
  const [rows, setRows] = useState<ComplaintRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [filter, setFilter] = useState<StatusFilter>("All")
  const [sortAsc, setSortAsc] = useState(false)

  async function refreshRows() {
    try {
      const data = await api.admin()
      setRows(data.items || [])
      setError("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load complaints")
    } finally {
      setLoading(false)
    }
  }

  async function handleDeleteComplaint(id: string) {
    if (!window.confirm("Are you sure you want to delete this complaint?")) {
      return
    }

    setLoading(true)
    setError("")
    try {
      await api.deleteComplaint(id)
      await refreshRows()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete complaint")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refreshRows()

    const onComplaintSubmitted = () => {
      void refreshRows()
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key === "municipal_last_complaint_at") {
        void refreshRows()
      }
    }

    const intervalId = window.setInterval(() => {
      void refreshRows()
    }, 15000)

    window.addEventListener("complaint-submitted", onComplaintSubmitted)
    window.addEventListener("storage", onStorage)

    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener("complaint-submitted", onComplaintSubmitted)
      window.removeEventListener("storage", onStorage)
    }
  }, [])

  const stats = useMemo(() => {
    const open = rows.filter((r) => r.status.toLowerCase() === "open").length
    const inProgress = rows.filter((r) => r.status.toLowerCase() === "in progress").length
    const resolved = rows.filter((r) => r.status.toLowerCase() === "resolved").length
    const escalated = rows.filter((r) => r.status.toLowerCase() === "escalated").length
    return { open, inProgress, resolved, escalated }
  }, [rows])

  const filtered = useMemo(() => {
    const f = rows.filter((row) => {
      if (filter === "All") return true
      return row.status.toLowerCase() === filter.toLowerCase()
    })
    return [...f].sort((a, b) => {
      const av = new Date(a.created_at).getTime()
      const bv = new Date(b.created_at).getTime()
      return sortAsc ? av - bv : bv - av
    })
  }, [rows, filter, sortAsc])

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <h1 className="text-2xl font-semibold">Admin Dashboard</h1>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-4"><p className="text-sm text-[var(--text-muted)]">Open</p><p className="text-2xl">{stats.open}</p></div>
        <div className="card p-4"><p className="text-sm text-[var(--text-muted)]">In Progress</p><p className="text-2xl">{stats.inProgress}</p></div>
        <div className="card p-4"><p className="text-sm text-[var(--text-muted)]">Resolved</p><p className="text-2xl">{stats.resolved}</p></div>
        <div className="card p-4"><p className="text-sm text-[var(--text-muted)]">Escalated</p><p className="text-2xl">{stats.escalated}</p></div>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        {(["All", "Open", "Resolved"] as StatusFilter[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`rounded-xl border px-3 py-1.5 text-sm ${
              filter === tab ? "border-[var(--accent)] text-[var(--accent)]" : "border-[var(--border)] text-[var(--text-muted)]"
            }`}
          >
            {tab}
          </button>
        ))}
        <button className="ml-auto button-primary text-sm" onClick={() => setSortAsc((v) => !v)}>
          Sort Date: {sortAsc ? "Asc" : "Desc"}
        </button>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="p-4">
            <div className="skeleton h-8" />
          </div>
        ) : error ? (
          <p className="p-4 text-sm text-[var(--danger)]">{error}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-sm">
              <thead className="bg-[var(--bg-surface)] text-[var(--text-muted)]">
                <tr>
                  <th className="border-b border-[var(--border)] px-3 py-2">ID</th>
                  <th className="border-b border-[var(--border)] px-3 py-2">Type</th>
                  <th className="border-b border-[var(--border)] px-3 py-2">Department</th>
                  <th className="border-b border-[var(--border)] px-3 py-2">Status</th>
                  <th className="border-b border-[var(--border)] px-3 py-2">Date</th>
                  <th className="border-b border-[var(--border)] px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr key={row.id}>
                    <td className="border-b border-[var(--border)] px-3 py-2 font-[var(--font-dm-mono)]">{row.id}</td>
                    <td className="border-b border-[var(--border)] px-3 py-2">{row.type}</td>
                    <td className="border-b border-[var(--border)] px-3 py-2">{row.department}</td>
                    <td className="border-b border-[var(--border)] px-3 py-2">{row.status}</td>
                    <td className="border-b border-[var(--border)] px-3 py-2">{new Date(row.created_at).toLocaleString()}</td>
                    <td className="border-b border-[var(--border)] px-3 py-2">
                      <button
                        type="button"
                        className="rounded-lg border border-[var(--danger)] px-2 py-1 text-[var(--danger)] text-xs"
                        onClick={() => void handleDeleteComplaint(row.id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
