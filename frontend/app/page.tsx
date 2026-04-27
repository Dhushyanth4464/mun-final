"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { GlobePulse } from "@/components/ui/cobe-globe-pulse"
import { api } from "@/lib/api"
import { ProtectedRoute } from "@/components/protected-route"

interface Stats {
  total: number
  resolved_today: number
  avg_response_hours: number
}

const fallbackStats: Stats = {
  total: 1248,
  resolved_today: 86,
  avg_response_hours: 11.4,
}

function HomePageContent() {
  const [stats, setStats] = useState<Stats>(fallbackStats)
  const [loading, setLoading] = useState(true)

  async function refreshStats() {
    try {
      const data = await api.stats()
      setStats(data)
    } catch {
      setStats(fallbackStats)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refreshStats()

    const onComplaintSubmitted = () => {
      void refreshStats()
    }

    const onStorage = (event: StorageEvent) => {
      if (event.key === "municipal_last_complaint_at") {
        void refreshStats()
      }
    }

    const intervalId = window.setInterval(() => {
      void refreshStats()
    }, 15000)

    window.addEventListener("complaint-submitted", onComplaintSubmitted)
    window.addEventListener("storage", onStorage)

    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener("complaint-submitted", onComplaintSubmitted)
      window.removeEventListener("storage", onStorage)
    }
  }, [])

  return (
    <div className="mx-auto max-w-6xl space-y-10">
      <section className="grid items-center gap-8 md:grid-cols-2">
        <div className="space-y-5">
          <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">Report local issues faster with AI-guided civic support.</h1>
          <p className="max-w-xl text-sm text-[var(--text-muted)] md:text-base">
            CivicBot helps residents file complaints, routes issues to the right departments, and keeps progress transparent.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/file" className="button-primary text-sm">
              Report an Issue
            </Link>
            <Link href="/chat" className="rounded-xl border border-[var(--border)] px-4 py-2 text-sm text-[var(--text-muted)]">
              Chat with Assistant
            </Link>
          </div>
        </div>

        <div className="flex items-center justify-center">
          <GlobePulse className="w-full max-w-[480px]" />
        </div>
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        {loading ? (
          <>
            <div className="skeleton h-24" />
            <div className="skeleton h-24" />
            <div className="skeleton h-24" />
          </>
        ) : (
          <>
            <div className="card p-4">
              <p className="text-sm text-[var(--text-muted)]">Total Reports</p>
              <p className="mt-1 text-2xl font-semibold">{stats.total}</p>
            </div>
            <div className="card p-4">
              <p className="text-sm text-[var(--text-muted)]">Resolved Today</p>
              <p className="mt-1 text-2xl font-semibold">{stats.resolved_today}</p>
            </div>
            <div className="card p-4">
              <p className="text-sm text-[var(--text-muted)]">Avg. Response Time</p>
              <p className="mt-1 text-2xl font-semibold">{stats.avg_response_hours}h</p>
            </div>
          </>
        )}
      </section>

      <hr className="border-[var(--border)]" />

      <section className="grid gap-3 md:grid-cols-3">
        {[
          "Describe your issue with location and details",
          "AI routes it to the right municipal department",
          "Track status updates until resolution",
        ].map((step, index) => (
          <div key={step} className="card flex items-center gap-3 p-4">
            <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[var(--accent)] text-xs text-[var(--accent)]">
              {index + 1}
            </span>
            <p className="text-sm text-[var(--text-muted)]">{step}</p>
          </div>
        ))}
      </section>
    </div>
  )
}

export default function HomePage() {
  return (
    <ProtectedRoute>
      <HomePageContent />
    </ProtectedRoute>
  )
}
