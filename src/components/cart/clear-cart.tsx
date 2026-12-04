'use client'
import { useEffect } from 'react'
import { useCart } from './cart-context'

/** Empties the cart once the order has been accepted by the server. */
export function ClearCart() {
  const { clear, ready } = useCart()
  useEffect(() => { if (ready) clear() }, [ready, clear])
  return null
}
