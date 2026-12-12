'use client';
import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useContext, useState } from 'react';
const VariantImageContext = createContext(null);
/** Lets the size picker swap the gallery's main photo (e.g. 450 g → 800 g pack). */
export function VariantImageProvider({ initial, children }) {
    const [image, setImage] = useState(initial);
    return _jsx(VariantImageContext.Provider, { value: { image, setImage }, children: children });
}
export const useVariantImage = () => useContext(VariantImageContext);
