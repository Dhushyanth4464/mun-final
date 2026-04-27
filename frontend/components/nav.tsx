"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useState } from "react"
import { useAuth } from "@/lib/auth-context"

const links = [
  { href: "/", label: "Home" },
  { href: "/chat", label: "Chat" },
  { href: "/file", label: "Report" },
  { href: "/track", label: "Track" },
  { href: "/admin", label: "Admin" },
]

export function Nav() {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const { user, signOut } = useAuth()

  const handleSignOut = async () => {
    await signOut()
    router.push('/login')
  }

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-[var(--border)] bg-[var(--bg)]/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 md:px-8">
        <Link href="/" className="flex items-center gap-2 text-sm" onClick={() => setOpen(false)}>
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)]" />
          <span className="font-mono">CivicBot</span>
        </Link>

        <div className="flex items-center gap-4">
          {user ? (
            <div className="flex items-center gap-4">
              <span className="text-sm text-[var(--text-muted)]">
                {user.email}
              </span>
              <button
                onClick={handleSignOut}
                className="text-sm text-[var(--text-muted)] hover:text-[var(--accent)]"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="text-sm text-[var(--text-muted)] hover:text-[var(--accent)]"
            >
              Sign In
            </Link>
          )}

          <button
            aria-label="Toggle navigation"
            className="rounded-lg border border-[var(--border)] px-2 py-1 text-sm md:hidden"
            onClick={() => setOpen((v) => !v)}
          >
            ☰
          </button>
        </div>

        <nav className="hidden items-center gap-5 md:flex">
          {links.map((link) => {
            const active = pathname === link.href
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`text-sm ${active ? "border-b border-[var(--accent)] text-[var(--accent)]" : "text-[var(--text-muted)]"}`}
              >
                {link.label}
              </Link>
            )
          })}
        </nav>
      </div>

      {open && (
        <div className="border-t border-[var(--border)] bg-[var(--bg)] px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-2">
            {links.map((link) => {
              const active = pathname === link.href
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className={`rounded-lg px-2 py-2 text-sm ${active ? "border border-[var(--accent)] text-[var(--accent)]" : "border border-[var(--border)] text-[var(--text-muted)]"}`}
                >
                  {link.label}
                </Link>
              )
            })}
            <div className="border-t border-[var(--border)] mt-2 pt-2">
              {user ? (
                <button
                  onClick={() => {
                    handleSignOut()
                    setOpen(false)
                  }}
                  className="w-full text-left rounded-lg px-2 py-2 text-sm border border-[var(--border)] text-[var(--text-muted)]"
                >
                  Sign Out
                </button>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setOpen(false)}
                  className="block rounded-lg px-2 py-2 text-sm border border-[var(--border)] text-[var(--text-muted)]"
                >
                  Sign In
                </Link>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  )
}
