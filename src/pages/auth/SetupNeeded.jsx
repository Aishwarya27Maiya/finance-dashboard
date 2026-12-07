import { Wordmark } from '@/components/Wordmark'

/** Shown instead of the app until .env.local has the Supabase keys. */
export function SetupNeeded() {
  return (
    <div className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-lg">
        <Wordmark />
        <h1 className="mt-8 font-display text-2xl font-semibold tracking-tight">Connect your Supabase project</h1>
        <p className="mt-2 text-muted">
          The app needs your project’s address and publishable key before anyone can sign in.
        </p>
        <ol className="mt-6 space-y-3 text-sm leading-relaxed">
          <li>
            <span className="font-medium">1.</span> In the project folder, copy <Code>.env.example</Code> to{' '}
            <Code>.env.local</Code>.
          </li>
          <li>
            <span className="font-medium">2.</span> In Supabase, open <b>Project Settings → API Keys</b> and copy the
            project URL and the <b>publishable</b> key into it.
          </li>
          <li>
            <span className="font-medium">3.</span> Stop the app (Ctrl+C) and start it again with{' '}
            <Code>npm run dev</Code>.
          </li>
        </ol>
        <p className="mt-6 text-sm text-muted">
          Step-by-step instructions are in <Code>docs/02-supabase-basics.md</Code>.
        </p>
      </div>
    </div>
  )
}

function Code({ children }) {
  return <code className="rounded bg-sunken px-1.5 py-0.5 text-[0.85em]">{children}</code>
}
