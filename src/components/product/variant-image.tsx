'use client'
import { createContext, useContext, useState } from 'react'

type Ctx = { image: string | null; setImage: (path: string | null) => void }
const VariantImageContext = createContext<Ctx | null>(null)

/** Lets the size picker swap the gallery's main photo (e.g. 450 g → 800 g pack). */
export function VariantImageProvider({ initial, children }: { initial: string | null; children: React.ReactNode }) {
  const [image, setImage] = useState<string | null>(initial)
  return <VariantImageContext.Provider value={{ image, setImage }}>{children}</VariantImageContext.Provider>
}

export const useVariantImage = () => useContext(VariantImageContext)
