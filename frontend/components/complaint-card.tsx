interface ComplaintCardProps {
  id: string
  issue_type: string
  department: string
  status: string
  created_at: string
}

export function ComplaintCard({ id, issue_type, department, status, created_at }: ComplaintCardProps) {
  return (
    <article className="card p-4 text-sm">
      <div className="mb-2 flex items-center justify-between">
        <span className="font-[var(--font-dm-mono)] text-xs text-[var(--text-muted)]">{id}</span>
        <span className="rounded-full border border-[var(--border)] px-2 py-0.5 text-xs text-[var(--text-muted)]">{status}</span>
      </div>
      <p className="font-medium">{issue_type}</p>
      <p className="text-[var(--text-muted)]">{department}</p>
      <p className="mt-2 text-xs text-[var(--text-muted)]">{new Date(created_at).toLocaleString()}</p>
    </article>
  )
}
