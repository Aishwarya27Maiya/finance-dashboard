import { clsx } from 'clsx'
import { LogOut, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { useEffect } from 'react'
import { NavLink } from 'react-router-dom'
import { navGroups, settingsPage } from '@/app/routes'
import { Wordmark } from '@/components/Wordmark'
import { initialsOf, useAuth } from '@/lib/auth'

/** Left navigation. On wide screens it can shrink to icons; on phones it slides in as a drawer. */
export function Sidebar({ collapsed, onToggleCollapsed, mobileOpen, onCloseMobile }) {
  useEffect(() => {
    if (!mobileOpen) return
    const onKey = (e) => e.key === 'Escape' && onCloseMobile()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mobileOpen, onCloseMobile])

  return (
    <>
      {/* Wide screens */}
      <aside
        className={clsx(
          'sticky top-0 hidden h-dvh flex-col border-r border-line md:flex',
          'transition-[width] duration-200 motion-reduce:transition-none',
          collapsed ? 'w-[4.5rem]' : 'w-64',
        )}
      >
        <div className={clsx('flex h-16 items-center', collapsed ? 'justify-center' : 'justify-between px-5')}>
          {!collapsed && <Wordmark />}
          <button
            type="button"
            onClick={onToggleCollapsed}
            className="rounded-lg p-2 text-muted hover:bg-sunken hover:text-ink"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>
        <SidebarBody compact={collapsed} />
      </aside>

      {/* Phones and small tablets */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="Close menu"
            onClick={onCloseMobile}
          />
          <aside className="relative flex h-full w-72 max-w-[85vw] flex-col border-r border-line bg-bg">
            <div className="flex h-16 items-center justify-between px-5">
              <Wordmark />
              <button
                type="button"
                onClick={onCloseMobile}
                className="rounded-lg p-2 text-muted hover:bg-sunken hover:text-ink"
                aria-label="Close menu"
              >
                <X size={18} />
              </button>
            </div>
            <SidebarBody compact={false} onNavigate={onCloseMobile} />
          </aside>
        </div>
      )}
    </>
  )
}

function SidebarBody({ compact, onNavigate }) {
  return (
    <>
      <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 pt-2">
        {navGroups.map((group, i) => (
          <div key={group.label} className="mb-5">
            {compact ? (
              i > 0 && <div className="mx-3 mb-3 h-px bg-line" aria-hidden />
            ) : (
              <p className="px-3 pb-1.5 text-xs font-medium text-faint">{group.label}</p>
            )}
            <ul className="space-y-0.5">
              {group.pages.map((page) => (
                <li key={page.path}>
                  <SideLink page={page} compact={compact} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="space-y-1 border-t border-line px-3 py-3">
        <SideLink page={settingsPage} compact={compact} onNavigate={onNavigate} />
        <UserRow compact={compact} />
      </div>
    </>
  )
}

/** Who is signed in, with a sign-out button */
function UserRow({ compact }) {
  const { user, profile, signOut } = useAuth()
  const name = profile?.display_name || user?.email || ''
  const initials = initialsOf(profile?.display_name ?? '', user?.email)
  const signOutButton = (
    <button
      type="button"
      onClick={() => void signOut()}
      className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-ink"
      aria-label="Sign out"
      title="Sign out"
    >
      <LogOut size={16} />
    </button>
  )

  return (
    <div className={clsx('flex items-center gap-3 rounded-lg py-2', compact ? 'flex-col' : 'px-3')}>
      <span
        className="grid size-8 shrink-0 place-items-center rounded-full bg-sunken text-xs font-semibold text-muted"
        title={compact ? name : undefined}
        aria-hidden
      >
        {initials}
      </span>
      {!compact && (
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-medium">{name}</span>
          {profile?.display_name && <span className="block truncate text-xs text-faint">{user?.email}</span>}
        </span>
      )}
      {signOutButton}
    </div>
  )
}

function SideLink({ page, compact, onNavigate }) {
  const Icon = page.icon
  return (
    <NavLink
      to={page.path}
      end={page.path === '/'}
      onClick={onNavigate}
      title={compact ? page.label : undefined}
      className={({ isActive }) =>
        clsx(
          'flex items-center gap-3 rounded-lg py-2 text-sm font-medium',
          compact ? 'justify-center' : 'px-3',
          isActive
            ? 'bg-surface text-ink shadow-[inset_0_0_0_1px_var(--line)]'
            : 'text-muted hover:bg-sunken hover:text-ink',
        )
      }
    >
      <Icon size={18} strokeWidth={1.75} aria-hidden />
      {compact ? <span className="sr-only">{page.label}</span> : page.label}
    </NavLink>
  )
}
