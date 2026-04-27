'use client'

import { ProtectedRoute } from '@/components/protected-route'
import { LoginForm } from '@/components/login-form'

export default function LoginPage() {
  return (
    <ProtectedRoute requireAuth={false}>
      <LoginForm />
    </ProtectedRoute>
  )
}
