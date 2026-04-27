"use client"

import { FormEvent, useMemo, useState } from "react"
import { api, ComplaintPayload } from "@/lib/api"

const issueTypes = ["Pothole", "Garbage", "Drainage", "Streetlight", "Water Leak", "Other"]

interface FormState extends ComplaintPayload {
  image_base64?: string
}

const initialState: FormState = {
  name: "",
  phone: "",
  email: "",
  issue_type: "Pothole",
  description: "",
  location: "",
}

function normalizeIssueTypeForVerification(issueType: string): string {
  const value = issueType.trim().toLowerCase()
  if (value.includes("pothole")) return "Pothole on Road"
  if (value.includes("garbage")) return "Garbage Dumping"
  if (value.includes("water")) return "Water Leakage"
  if (value.includes("traffic")) return "Traffic Congestion"
  return issueType
}

export function ComplaintForm() {
  const [step, setStep] = useState(1)
  const [form, setForm] = useState<FormState>(initialState)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [complaintId, setComplaintId] = useState("")
  const [usedDeviceLocation, setUsedDeviceLocation] = useState(false)
  const [geoLoading, setGeoLoading] = useState(false)
  const [imageVerificationMessage, setImageVerificationMessage] = useState("")

  const canAdvance = useMemo(() => {
    if (step === 1) return form.name.trim() && form.phone.trim()
    if (step === 2) return form.issue_type && form.description.trim() && form.location.trim()
    return true
  }, [form, step])

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result
      if (typeof result === "string") {
        setForm((prev) => ({ ...prev, image_base64: result }))
      }
    }
    reader.readAsDataURL(file)
  }

  async function handleUseCurrentLocation() {
    if (geoLoading) return
    setGeoLoading(true)
    setError("")

    if (!navigator.geolocation) {
      setError("Geolocation is not supported on this device/browser. Please enter location manually.")
      setGeoLoading(false)
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const latitude = position.coords.latitude
        const longitude = position.coords.longitude
        setForm((prev) => ({ ...prev, location: `${latitude}, ${longitude}` }))
        setUsedDeviceLocation(true)
        setGeoLoading(false)
      },
      () => {
        setError("Location access denied/unavailable. Please enter location manually.")
        setGeoLoading(false)
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    )
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (step < 3) {
      setStep((s) => s + 1)
      return
    }

    setLoading(true)
    setError("")
    setImageVerificationMessage("")
    try {
      if (!form.image_base64) {
        setError("Please upload an image before submitting.")
        return
      }

      const verification = await api.photos(
        `report-${crypto.randomUUID()}`,
        [form.image_base64],
        normalizeIssueTypeForVerification(form.issue_type),
        !usedDeviceLocation
      )

      if (!verification.ok) {
        setError(verification.message)
        return
      }

      if (verification.issue_verification_message) {
        setImageVerificationMessage(verification.issue_verification_message)
      }

      if (!verification.issue_confirmed && verification.issue_verification_available) {
        setError(verification.issue_verification_message || "Uploaded image does not match selected issue.")
        return
      }

      if (!verification.issue_confirmed && !verification.issue_verification_available) {
        setImageVerificationMessage(
          verification.issue_verification_message || "Image verification is unavailable, but your report can still be submitted."
        )
      }

      const response = await api.file(form)
      setComplaintId(response.complaint_id)
      setForm(initialState)
      setStep(1)
      setUsedDeviceLocation(false)

      try {
        localStorage.setItem("municipal_last_complaint_at", String(Date.now()))
        window.dispatchEvent(new Event("complaint-submitted"))
      } catch {
        // no-op
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed")
    } finally {
      setLoading(false)
    }
  }

  return (
    <form className="card mx-auto max-w-3xl p-5" onSubmit={(e) => void submit(e)}>
      <div className="mb-5 flex items-center gap-2">
        {[1, 2, 3].map((num) => (
          <div key={num} className="flex items-center gap-2">
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full border text-xs ${
                step >= num ? "border-[var(--accent)] text-[var(--accent)]" : "border-[var(--border)] text-[var(--text-muted)]"
              }`}
            >
              {num}
            </span>
            {num < 3 && <span className="h-px w-8 bg-[var(--border)]" />}
          </div>
        ))}
      </div>

      {step === 1 && (
        <div className="space-y-3">
          <h2 className="text-lg">Your Details</h2>
          <input className="input" placeholder="Name" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} />
          <input className="input" placeholder="Phone" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
          <input className="input" placeholder="Email (optional)" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <h2 className="text-lg">Issue Details</h2>
          <select className="input" value={form.issue_type} onChange={(e) => setForm((p) => ({ ...p, issue_type: e.target.value }))}>
            {issueTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
          <textarea
            className="input min-h-28"
            placeholder="Describe the issue"
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
          />
          <input className="input" placeholder="Location (address or lat,lng)" value={form.location} onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))} />
          <button
            type="button"
            className="button-primary w-fit text-sm"
            onClick={() => void handleUseCurrentLocation()}
            disabled={geoLoading}
          >
            {geoLoading ? "Detecting location..." : "Use Current Device Location"}
          </button>
          <input className="input" type="file" accept="image/*" onChange={(e) => void handleFile(e)} />
          <p className="text-xs text-[var(--text-muted)]">
            {usedDeviceLocation
              ? "Device location selected. Image geotag is optional, but issue image must match selected issue."
              : "Manual location selected. Uploaded image must be geo-tagged and must match selected issue."}
          </p>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3">
          <h2 className="text-lg">Review & Submit</h2>
          <div className="card p-4 text-sm">
            <p>
              <span className="text-[var(--text-muted)]">Name:</span> {form.name}
            </p>
            <p>
              <span className="text-[var(--text-muted)]">Phone:</span> {form.phone}
            </p>
            <p>
              <span className="text-[var(--text-muted)]">Type:</span> {form.issue_type}
            </p>
            <p>
              <span className="text-[var(--text-muted)]">Location:</span> {form.location}
            </p>
            <p>
              <span className="text-[var(--text-muted)]">Description:</span> {form.description}
            </p>
          </div>
        </div>
      )}

      {error && <p className="mt-3 text-sm text-[var(--danger)]">{error}</p>}
      {imageVerificationMessage && !error && <p className="mt-3 text-sm text-[var(--text-muted)]">{imageVerificationMessage}</p>}
      {complaintId && (
        <p className="mt-3 text-sm text-[var(--success)]">
          Complaint submitted. ID: <span className="font-[var(--font-dm-mono)]">{complaintId}</span>
        </p>
      )}

      <div className="mt-5 flex items-center justify-between">
        <button
          type="button"
          className="rounded-xl border border-[var(--border)] px-3 py-2 text-sm text-[var(--text-muted)]"
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          disabled={step === 1}
        >
          Back
        </button>
        <button type="submit" className="button-primary text-sm" disabled={!canAdvance || loading}>
          {step < 3 ? "Next" : loading ? "Submitting..." : "Submit"}
        </button>
      </div>
    </form>
  )
}
