'use client';
import { jsx as _jsx } from "react/jsx-runtime";
import { createContext, useContext } from 'react';
const LocaleContext = createContext(null);
export function LocaleProvider({ value, children }) {
    return _jsx(LocaleContext.Provider, { value: value, children: children });
}
export function useLocale() {
    const v = useContext(LocaleContext);
    if (!v)
        throw new Error('useLocale outside LocaleProvider');
    return v;
}
