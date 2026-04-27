import type { Metadata } from "next"
import { GeistSans } from "geist/font/sans"
import { DM_Mono } from "next/font/google"
import "./globals.css"
import { Nav } from "@/components/nav"
import { AuthProvider } from "@/lib/auth-context"

const dmMono = DM_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-dm-mono",
})

export const metadata: Metadata = {
  title: "CivicBot",
  description: "Municipal Issue Reporting & AI Chat System",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body className={`${GeistSans.className} ${dmMono.variable} bg-[var(--bg)] text-[var(--text)]`}>
        <AuthProvider>
          <Nav />
          <main className="px-4 pt-24 pb-10 md:px-8">{children}</main>
        </AuthProvider>
      </body>
    </html>
  )
}
