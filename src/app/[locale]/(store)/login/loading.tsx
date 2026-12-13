// Only on pages rendered per request: a loading boundary above the catch-all would stream unknown paths with status 200.
import { FormSkeleton } from '@/components/layout/form-skeleton'

export default function Loading() {
  return <FormSkeleton fields={2} />
}
