/**
 * Re-mounted on every navigation (unlike the layout), so each new page fades in instead of swapping abruptly.
 * Opacity only: a transform here would shift anything the page pins to the screen while it animates.
 */
export default function StoreTemplate({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>
}
