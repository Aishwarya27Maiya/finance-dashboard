import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button, FormMessage, Segmented } from '@/components/form'
import { deleteCategory, saveCategory, useCategories } from '@/features/categories/api'

/** Add, rename and delete categories. Shown in Settings. */
export function CategoryManager() {
  const categories = useCategories()
  const [kind, setKind] = useState('expense')
  const [newName, setNewName] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const list = (categories.data ?? []).filter((c) => c.kind === kind)

  async function run(action) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  function onAdd(e) {
    e.preventDefault()
    if (!newName.trim()) return
    void run(async () => {
      await saveCategory({ name: newName, kind, color: null })
      setNewName('')
    })
  }

  function onDelete(c) {
    if (window.confirm(`Delete “${c.name}”? Transactions in it become uncategorised.`))
      void run(() => deleteCategory(c.id))
  }

  return (
    <div className="space-y-4">
      <div className="max-w-xs">
        <Segmented
          label="Category type"
          value={kind}
          onChange={(k) => {
            setKind(k)
            setEditingId(null)
          }}
          options={[
            { value: 'expense', label: 'Spending' },
            { value: 'income', label: 'Income' },
          ]}
        />
      </div>

      {categories.isPending && <p className="text-sm text-muted">Loading…</p>}

      <ul className="divide-y divide-line rounded-xl border border-line">
        {list.map((c) =>
          editingId === c.id ? (
            <li key={c.id} className="px-3 py-2">
              <RenameForm
                category={c}
                onCancel={() => setEditingId(null)}
                onSave={(name) =>
                  void run(async () => {
                    await saveCategory({ name, kind: c.kind, color: c.color }, c.id)
                    setEditingId(null)
                  })
                }
              />
            </li>
          ) : (
            <li key={c.id} className="flex items-center gap-2 px-4 py-2.5 text-sm">
              <span className="flex-1">{c.name}</span>
              <button
                type="button"
                onClick={() => setEditingId(c.id)}
                className="rounded-md p-1.5 text-muted hover:bg-sunken hover:text-ink"
                aria-label={`Rename ${c.name}`}
              >
                <Pencil size={14} />
              </button>
              <button
                type="button"
                onClick={() => onDelete(c)}
                className="rounded-md p-1.5 text-muted hover:bg-sunken hover:text-negative"
                aria-label={`Delete ${c.name}`}
              >
                <Trash2 size={14} />
              </button>
            </li>
          ),
        )}
      </ul>

      <form onSubmit={onAdd} className="flex gap-2">
        <label htmlFor="new-category" className="sr-only">
          New {kind === 'income' ? 'income' : 'spending'} category
        </label>
        <input
          id="new-category"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={kind === 'income' ? 'e.g. Rental income' : 'e.g. Pets, Kids, Education'}
          className="h-10 flex-1 rounded-lg border border-line bg-surface px-3 text-sm outline-none placeholder:text-faint focus:border-ink"
        />
        <Button type="submit" variant="secondary" busy={busy} disabled={!newName.trim()}>
          <Plus size={16} aria-hidden /> Add
        </Button>
      </form>

      {error && <FormMessage tone="error">{error}</FormMessage>}
    </div>
  )
}

function RenameForm({ category, onSave, onCancel }) {
  const [name, setName] = useState(category.name)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (name.trim()) onSave(name)
      }}
      className="flex gap-2"
    >
      <label htmlFor={`rename-${category.id}`} className="sr-only">
        New name for {category.name}
      </label>
      <input
        id={`rename-${category.id}`}
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}
        className="h-9 flex-1 rounded-lg border border-line bg-surface px-3 text-sm outline-none focus:border-ink"
      />
      <Button type="submit" className="h-9">
        Save
      </Button>
      <Button type="button" variant="secondary" className="h-9" onClick={onCancel}>
        Cancel
      </Button>
    </form>
  )
}
