import { ComplaintForm } from "@/components/complaint-form"

export default function FilePage() {
  return (
    <div className="space-y-4">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-semibold">File a Complaint</h1>
        <p className="mt-1 text-sm text-[var(--text-muted)]">Submit details in three quick steps.</p>
      </div>
      <ComplaintForm />
    </div>
  )
}
