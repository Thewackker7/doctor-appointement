import type { Metadata, Viewport } from 'next'
import { Inter, Roboto } from 'next/font/google'
import { ThemeProvider } from '@/components/theme-provider'
import './globals.css'

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' })
const roboto = Roboto({ subsets: ['latin'], weight: ['500', '700'], variable: '--font-roboto' })

export const metadata: Metadata = {
  title: 'CareQueue — Appointments & live clinic queue',
  description:
    'Book doctor appointments, track your token in real time, and manage the clinic queue for patients, doctors, receptionists, and admins.',
  generator: 'v0.app',
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f6fafa' },
    { media: '(prefers-color-scheme: dark)', color: '#161d22' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${roboto.variable} bg-background`}>
      <body className="antialiased">
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
          {children}
        </ThemeProvider>
      </body>
    </html>
  )
}
