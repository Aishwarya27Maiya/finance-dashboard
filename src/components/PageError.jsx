import { Component } from 'react'

/*
  Catches a page that fails to open, so you get a message and a way out
  instead of a blank screen.

  The usual cause is the app being updated while a tab is open: the tab asks
  for the old copy of a page, which no longer exists. Reloading fetches the new
  one, so for that case we reload by ourselves, once.
*/

const RELOADED_KEY = 'page-error-reloaded'

const isLoadError = (error) =>
  /dynamically imported module|Importing a module script failed|Loading chunk|Failed to fetch/i.test(
    String(error?.message ?? error),
  )

export class PageError extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error) {
    console.error(error)
    // At most one automatic reload every 10 seconds, so a page that keeps
    // failing shows the message below instead of reloading forever
    const last = Number(sessionStorage.getItem(RELOADED_KEY) ?? 0)
    if (isLoadError(error) && Date.now() - last > 10_000) {
      sessionStorage.setItem(RELOADED_KEY, String(Date.now()))
      window.location.reload()
    }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <section role="alert" className="max-w-prose rounded-2xl border border-line bg-surface p-6">
        <h2 className="font-display text-lg font-semibold tracking-tight">This page didn’t open</h2>
        <p className="mt-1 text-sm text-muted">
          {isLoadError(this.state.error)
            ? 'The app was probably updated while this tab was open. Reload to get the latest version.'
            : 'Something went wrong while showing it. Reloading usually fixes it; your data is safe.'}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 inline-flex h-10 items-center rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink"
        >
          Reload
        </button>
      </section>
    )
  }
}
