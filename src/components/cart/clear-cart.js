'use client';
import { useEffect } from 'react';
import { useCart } from './cart-context';
import { clearCheckoutDraft } from '@/components/checkout/draft';
/** Empties the cart (and the checkout draft) once the order has been accepted by the server. */
export function ClearCart() {
    const { clear, ready } = useCart();
    useEffect(() => { if (ready) {
        clear();
        clearCheckoutDraft();
    } }, [ready, clear]);
    return null;
}
