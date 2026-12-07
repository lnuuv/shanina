// What the customer has typed at checkout, kept for this tab so leaving to add a product
// (or a failed placement) never costs them the form. Cleared once an order is accepted.
export const DRAFT_KEY = 'mad-checkout-draft-v1'

export type CheckoutDraft = {
  name: string; phone: string; email: string; orderType: string; zoneId: string
  area: string; line1: string; directions: string; notes: string; payment: string; code: string
}

export function loadCheckoutDraft(): Partial<CheckoutDraft> {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || '{}')
    if (!raw || typeof raw !== 'object') return {}
    return Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'string')) as Partial<CheckoutDraft>
  } catch { return {} }
}

export function saveCheckoutDraft(d: CheckoutDraft) {
  try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d)) } catch { /* private mode */ }
}

export function clearCheckoutDraft() {
  try { sessionStorage.removeItem(DRAFT_KEY) } catch { /* private mode */ }
}
