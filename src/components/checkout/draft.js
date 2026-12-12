// What the customer has typed at checkout, kept for this tab so leaving to add a product
// (or a failed placement) never costs them the form. Cleared once an order is accepted.
export const DRAFT_KEY = 'mad-checkout-draft-v1';
export function loadCheckoutDraft() {
    try {
        const raw = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || '{}');
        if (!raw || typeof raw !== 'object')
            return {};
        return Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'string'));
    }
    catch {
        return {};
    }
}
export function saveCheckoutDraft(d) {
    try {
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    }
    catch { /* private mode */ }
}
export function clearCheckoutDraft() {
    try {
        sessionStorage.removeItem(DRAFT_KEY);
    }
    catch { /* private mode */ }
}
