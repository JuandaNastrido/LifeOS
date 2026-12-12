import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/database'

export function usePlanningData() {
  const tasks = useLiveQuery(() => db.tasks.toArray(), [])
  const categories = useLiveQuery(() => db.taskCategories.toArray(), [])
  const routines = useLiveQuery(() => db.routines.toArray(), [])
  const settings = useLiveQuery(() => db.userSettings.get('default'), [])
  return { tasks: tasks ?? [], categories: categories ?? [], routines: routines ?? [], settings, isLoading: tasks === undefined || categories === undefined || routines === undefined || settings === undefined }
}
