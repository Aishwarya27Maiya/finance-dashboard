import { useQuery } from '@tanstack/react-query'
import { keys, queryClient } from '@/lib/queries'
import { supabase } from '@/lib/supabase'

/** Your savings goals, oldest first */
export function useGoals() {
  return useQuery({
    queryKey: keys.goals,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('goals')
        .select('id, name, target_amount, saved_amount, currency, target_date, created_at')
        .order('created_at')
      if (error) throw new Error(error.message)
      return data.map((g) => ({
        ...g,
        target_amount: Number(g.target_amount),
        saved_amount: Number(g.saved_amount),
        created_on: g.created_at.slice(0, 10), // the day "on track" is measured from
      }))
    },
  })
}

export async function saveGoal(input, id) {
  const row = { ...input, name: input.name.trim() }
  const { error } = id
    ? await supabase.from('goals').update(row).eq('id', id)
    : await supabase.from('goals').insert(row)
  if (error) throw new Error(error.message)
  await queryClient.invalidateQueries({ queryKey: keys.goals })
}

/** Adds to (or, with a negative amount, takes from) what you've saved */
export async function addToGoal(goal, amount) {
  const saved = Math.max(Math.round((goal.saved_amount + amount) * 100) / 100, 0)
  await saveGoal({ name: goal.name, saved_amount: saved }, goal.id)
}

export async function deleteGoal(id) {
  const { error } = await supabase.from('goals').delete().eq('id', id)
  if (error) throw new Error(error.message)
  await queryClient.invalidateQueries({ queryKey: keys.goals })
}
