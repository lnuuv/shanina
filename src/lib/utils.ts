/** Joins class names, skipping falsy values (the shadcn `cn` helper without extra dependencies). */
export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ')
}
