import { Suspense, useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { allPages, extraTitles } from '@/app/routes'
import { PageError } from '@/components/PageError'
import { Sidebar } from '@/components/Sidebar'
import { TopBar } from '@/components/TopBar'

const COLLAPSED_KEY = 'fd-sidebar-collapsed'

/** The frame around every page: sidebar on the left, top bar, and the page itself. */
export function Layout() {
  const { pathname } = useLocation()
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === '1')
  const [mobileOpen, setMobileOpen] = useState(false)

  const title = allPages.find((p) => p.path === pathname)?.label ?? extraTitles[pathname] ?? 'Page not found'

  useEffect(() => {
    document.title = `${title} · Finance`
  }, [title])

  const closeMobile = useCallback(() => setMobileOpen(false), [])

  function toggleCollapsed() {
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSED_KEY, c ? '0' : '1')
      return !c
    })
  }

  return (
    <div className="min-h-dvh md:flex">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapsed={toggleCollapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={closeMobile}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar title={title} onOpenMenu={() => setMobileOpen(true)} />
        <main className="flex-1 px-4 py-8 md:px-8">
          {/* key: moving to another page clears an error shown for the last one */}
          <PageError key={pathname}>
            <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
              <Outlet />
            </Suspense>
          </PageError>
        </main>
      </div>
    </div>
  )
}
