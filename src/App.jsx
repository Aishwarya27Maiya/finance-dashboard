import { QueryClientProvider } from '@tanstack/react-query'
import { lazy } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Layout } from '@/app/Layout'
import { RequireAuth } from '@/app/RequireAuth'
import { allPages, settingsPage } from '@/app/routes'
import { queryClient } from '@/lib/queries'
import { AuthProvider } from '@/lib/auth'
import { PreferencesProvider } from '@/lib/preferences'
import { ThemeProvider } from '@/lib/theme'
import { AuthLayout, GuestOnly } from '@/pages/auth/AuthLayout'
import { LoginPage } from '@/pages/auth/LoginPage'
import { ForgotPasswordPage, ResetPasswordPage } from '@/pages/auth/PasswordPages'
import { SignupPage } from '@/pages/auth/SignupPage'
import { NotFoundPage } from '@/pages/NotFoundPage'

/*
  Each page is loaded only when you first open it (React.lazy), so the first
  visit downloads less. The charts library, for example, isn't loaded until a
  page with a chart opens. While a page loads, Layout shows "Loading…".
*/
const page = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })))

const AccountsPage = page(() => import('@/pages/AccountsPage'), 'AccountsPage')
const AnalyticsPage = page(() => import('@/pages/AnalyticsPage'), 'AnalyticsPage')
const BoardPage = page(() => import('@/pages/BoardPage'), 'BoardPage')
const DashboardPage = page(() => import('@/pages/DashboardPage'), 'DashboardPage')
const GoalsPage = page(() => import('@/pages/GoalsPage'), 'GoalsPage')
const ImportPage = page(() => import('@/pages/ImportPage'), 'ImportPage')
const InvestmentsPage = page(() => import('@/pages/InvestmentsPage'), 'InvestmentsPage')
const ReviewPage = page(() => import('@/pages/ReviewPage'), 'ReviewPage')
const SettingsPage = page(() => import('@/pages/SettingsPage'), 'SettingsPage')
const SubscriptionsPage = page(() => import('@/pages/SubscriptionsPage'), 'SubscriptionsPage')
const TransactionsPage = page(() => import('@/pages/TransactionsPage'), 'TransactionsPage')
const TripsPage = page(() => import('@/pages/TripsPage'), 'TripsPage')

/** The page shown at each sidebar address */
const pages = {
  '/': <DashboardPage />,
  '/board': <BoardPage />,
  '/review': <ReviewPage />,
  '/transactions': <TransactionsPage />,
  '/accounts': <AccountsPage />,
  '/subscriptions': <SubscriptionsPage />,
  '/trips': <TripsPage />,
  '/goals': <GoalsPage />,
  '/investments': <InvestmentsPage />,
  '/analytics': <AnalyticsPage />,
  [settingsPage.path]: <SettingsPage />,
}

export default function App() {
  return (
    <ThemeProvider>
      <PreferencesProvider>
        <AuthProvider>
          <QueryClientProvider client={queryClient}>
            {/* basename lets the app live in a sub-folder, like /finance-dashboard/ on GitHub Pages */}
            <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
              <Routes>
                {/* Pages you can see without signing in */}
                <Route element={<AuthLayout />}>
                  <Route
                    path="/login"
                    element={
                      <GuestOnly>
                        <LoginPage />
                      </GuestOnly>
                    }
                  />
                  <Route
                    path="/signup"
                    element={
                      <GuestOnly>
                        <SignupPage />
                      </GuestOnly>
                    }
                  />
                  <Route
                    path="/forgot-password"
                    element={
                      <GuestOnly>
                        <ForgotPasswordPage />
                      </GuestOnly>
                    }
                  />
                  <Route path="/reset-password" element={<ResetPasswordPage />} />
                </Route>

                {/* Everything else needs you to be signed in */}
                <Route element={<RequireAuth />}>
                  <Route element={<Layout />}>
                    {allPages.map((page) => (
                      <Route key={page.path} path={page.path} element={pages[page.path]} />
                    ))}
                    <Route path="/transactions/import" element={<ImportPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Route>
                </Route>
              </Routes>
            </BrowserRouter>
          </QueryClientProvider>
        </AuthProvider>
      </PreferencesProvider>
    </ThemeProvider>
  )
}
