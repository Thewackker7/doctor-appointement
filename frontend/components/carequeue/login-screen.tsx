'use client'

import Image from 'next/image'
import { useState, type FormEvent } from 'react'
import { sendPasswordResetEmail } from 'firebase/auth'
import { firebaseAuth, firebaseConfigured } from '@/lib/firebase'
import { ArrowRight, Eye, EyeOff, HeartPulse, Loader2, ShieldCheck, Stethoscope, UserRound, Users, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ThemeToggle } from '@/components/theme-toggle'
import { demoAccounts, roleLabels, type Role } from '@/lib/care-data'
import { cn } from '@/lib/utils'
import { useCare } from './care-store'
import { Field, inputClass } from './primitives'

const roleIcons: Record<Role, typeof UserRound> = {
  patient: UserRound,
  doctor: Stethoscope,
  receptionist: Users,
  admin: Wrench,
}

type Mode = 'signin' | 'register'

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
        <HeartPulse className="size-5" aria-hidden />
      </span>
      <span className="font-heading text-lg font-semibold tracking-tight">CareQueue</span>
    </div>
  )
}

export function LoginScreen() {
  const { signIn, signInWithGoogle, register, error: sessionError } = useCare()
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState('')

  function fillDemo(role: Role) {
    const account = demoAccounts.find((a) => a.role === role)
    if (!account) return
    setMode('signin')
    setEmail(account.email)
    setPassword(account.password)
    setError('')
    setNotice('')
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (mode === 'register') {
      if (name.trim().length < 2) return setError('Please enter your full name.')
      if (password.length < 10) return setError('Your password needs at least 10 characters.')
    }
    setLoading(true)
    try {
      if (mode === 'register') await register({ name: name.trim(), email: email.trim(), password, phone })
      else await signIn(email.trim(), password)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed. Please try again.')
    } finally { setLoading(false) }
  }

  async function handleGoogleSignIn() {
    setError('')
    setNotice('')
    setLoading(true)
    try {
      await signInWithGoogle()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Google sign-in failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden lg:block">
        <Image
          src="/images/clinic-waiting.png"
          alt="A calm, sunlit clinic waiting room with wooden benches and plants"
          fill
          priority
          sizes="50vw"
          className="object-cover"
        />
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-4 bg-linear-to-t from-foreground/70 to-transparent p-10 pt-32 text-background dark:from-background/90 dark:text-foreground">
          <p className="max-w-md font-heading text-3xl font-semibold leading-tight text-balance">
            Less time in the waiting room. More time feeling better.
          </p>
          <p className="max-w-md text-sm leading-relaxed opacity-90">
            Book visits, follow your token live, and arrive right when the doctor is ready for you.
          </p>
        </div>
      </aside>

      <section className="flex flex-col px-5 py-6 sm:px-10">
        <header className="flex items-center justify-between">
          <Logo />
          <ThemeToggle />
        </header>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 py-10">
          <div className="flex flex-col gap-2">
            <h1 className="text-3xl font-semibold tracking-tight text-balance">
              {mode === 'signin' ? 'Welcome back' : 'Create your patient account'}
            </h1>
            <p className="text-muted-foreground leading-relaxed">
              {mode === 'signin'
                ? 'Patients, doctors, front desk staff, and administrators all sign in here. Your dashboard opens based on the role assigned to your account.'
                : 'It only takes a minute. Staff accounts are created by your clinic admin.'}
            </p>
          </div>

          <div role="tablist" aria-label="Account" className="grid grid-cols-2 rounded-xl bg-muted p-1">
            {(['signin', 'register'] as const).map((m) => (
              <button
                key={m}
                role="tab"
                type="button"
                aria-selected={mode === m}
                onClick={() => {
                  setMode(m)
                  setError('')
                }}
                className={cn(
                  'h-9 rounded-lg text-sm font-medium transition-all',
                  mode === m ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {m === 'signin' ? 'Sign in' : 'Register'}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleGoogleSignIn()}
            className="flex h-11 items-center justify-center gap-3 rounded-xl border bg-card text-sm font-medium transition-colors hover:bg-muted disabled:opacity-60"
          >
            <span aria-hidden="true" className="grid size-5 place-items-center rounded-full bg-white font-bold text-[#4285F4]">G</span>
            Continue with Google
          </button>
          <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            Or use email
            <span className="h-px flex-1 bg-border" />
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate={false}>
            {mode === 'register' && (
              <Field label="Full name" htmlFor="name">
                <input id="name" className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Priya Sharma" required />
              </Field>
            )}
            <Field label="Email" htmlFor="email">
              <input
                id="email"
                type="email"
                className={inputClass}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="you@example.com"
                required
              />
            </Field>
            <Field label="Password" htmlFor="password">
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  className={cn(inputClass, 'pr-11')}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'register' ? 'At least 10 characters' : '••••••••'}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </Field>
            {mode === 'register' && (
              <Field label="Phone" hint="(optional)" htmlFor="phone">
                <input id="phone" type="tel" className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="+1 555 000 0000" />
              </Field>
            )}

            {(error || sessionError) && (
              <p role="alert" className="rounded-xl bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
                {error || sessionError}
              </p>
            )}
            {notice && <p role="status" className="text-sm text-success">{notice}</p>}

            <Button type="submit" disabled={loading} className="mt-2 h-11 rounded-xl text-sm">
              {loading ? <Loader2 className="animate-spin" /> : null}
              {mode === 'signin' ? 'Sign in' : 'Create account'}
              {!loading && <ArrowRight />}
            </Button>

            {mode === 'signin' && (
              <button type="button" className="text-center text-sm text-muted-foreground underline-offset-4 hover:underline" onClick={async () => {
                setError(''); setNotice('')
                if (!email.trim()) { setError('Enter your email address first.'); return }
                if (!firebaseConfigured || !firebaseAuth) { setError('Contact your clinic front desk to reset your password.'); return }
                try {
                  await sendPasswordResetEmail(firebaseAuth, email.trim())
                  setNotice('If an account exists for that email, a password reset link has been sent.')
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Could not send the password reset email.')
                }
              }}>
                Forgot your password?
              </button>
            )}
          </form>

          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              Try a demo account
              <span className="h-px flex-1 bg-border" />
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(Object.keys(roleLabels) as Role[]).map((role) => {
                const Icon = roleIcons[role]
                return (
                  <button
                    key={role}
                    type="button"
                    onClick={() => fillDemo(role)}
                    className="flex flex-col items-center gap-1.5 rounded-xl border bg-card px-2 py-3 text-xs font-medium transition-colors hover:border-primary/50 hover:bg-secondary"
                  >
                    <Icon className="size-4 text-primary" aria-hidden />
                    {roleLabels[role]}
                  </button>
                )
              })}
            </div>
            <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <ShieldCheck className="size-3.5" aria-hidden />
              Demo buttons only fill the form — you still sign in.
            </p>
          </div>
        </div>
      </section>
    </main>
  )
}
