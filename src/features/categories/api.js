import { useQuery } from '@tanstack/react-query'
import { keys, queryClient } from '@/lib/queries'
import { supabase } from '@/lib/supabase'

export function useCategories() {
  return useQuery({
    queryKey: keys.categories,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('categories')
        .select('id, name, kind, color, icon')
        .order('kind')
        .order('name')
      if (error) throw new Error(error.message)
      return data
    },
  })
}

export async function saveCategory(input, id) {
  const row = { ...input, name: input.name.trim() }
  const { error } = id
    ? await supabase.from('categories').update(row).eq('id', id)
    : await supabase.from('categories').insert(row)
  if (error) {
    if (error.code === '23505') throw new Error(`You already have a category called “${row.name}”.`)
    throw new Error(error.message)
  }
  await queryClient.invalidateQueries({ queryKey: keys.categories })
}

/** Transactions in a deleted category become uncategorised; budgets for it are removed. */
export async function deleteCategory(id) {
  const { error } = await supabase.from('categories').delete().eq('id', id)
  if (error) throw new Error(error.message)
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: keys.categories }),
    queryClient.invalidateQueries({ queryKey: keys.transactions }),
  ])
}
