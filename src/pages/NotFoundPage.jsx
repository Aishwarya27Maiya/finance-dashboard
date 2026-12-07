import { Link } from 'react-router-dom'

/** Shown for an address that isn't a page */
export function NotFoundPage() {
  return (
    <div className="max-w-prose">
      <p className="text-lg text-muted">There is no page at this address.</p>
      <Link to="/" className="mt-4 inline-block text-sm font-medium underline underline-offset-4">
        Go to the dashboard
      </Link>
    </div>
  )
}
