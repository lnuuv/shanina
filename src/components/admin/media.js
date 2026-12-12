'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useId, useRef, useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { uploadMedia } from '@/app/actions/admin';
import { adminError } from '@/lib/i18n/admin';
import { mediaUrl } from '@/lib/env';
import { useAdmin } from './provider';
async function send(file, folder) {
    const fd = new FormData();
    fd.set('file', file);
    fd.set('folder', folder);
    return uploadMedia(fd);
}
/** Single image stored in the "media" bucket; the value is the storage path. */
export function ImageField({ value, onChange, folder = 'products', label }) {
    const { d, toast } = useAdmin();
    const [busy, setBusy] = useState(false);
    const input = useRef(null);
    const id = useId();
    const src = mediaUrl(value);
    return (_jsxs("div", { children: [_jsx("span", { className: "a-label", id: `${id}-l`, children: label }), _jsxs("div", { className: "flex items-center gap-4", children: [_jsx("div", { className: "grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-[var(--radius-sm)] border border-dashed border-line-strong bg-surface-2", children: src ? _jsx("img", { src: src, alt: "", className: "h-full w-full object-cover" }) : _jsx(ImagePlus, { size: 22, className: "text-muted", "aria-hidden": true }) }), _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("input", { ref: input, type: "file", accept: "image/jpeg,image/png,image/webp", className: "sr-only", "aria-labelledby": `${id}-l`, onChange: async (e) => {
                                    const f = e.target.files?.[0];
                                    e.target.value = '';
                                    if (!f)
                                        return;
                                    setBusy(true);
                                    const res = await send(f, folder).catch(() => ({ ok: false, error: 'upload_failed' }));
                                    setBusy(false);
                                    if (res.ok)
                                        onChange(String(res.data));
                                    else
                                        toast(adminError(d, res.error), 'error');
                                } }), _jsxs("button", { type: "button", className: "btn btn-secondary btn-sm", disabled: busy, onClick: () => input.current?.click(), children: [busy ? _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }) : _jsx(ImagePlus, { size: 14, "aria-hidden": true }), busy ? d.common.uploading : value ? d.common.replace : d.common.upload] }), value && _jsx("button", { type: "button", className: "btn btn-ghost btn-sm", onClick: () => onChange(null), children: d.common.remove })] })] })] }));
}
export function GalleryField({ value, onChange, folder = 'products', label }) {
    const { d, toast } = useAdmin();
    const [busy, setBusy] = useState(false);
    const input = useRef(null);
    return (_jsxs("div", { children: [_jsx("span", { className: "a-label", children: label }), _jsxs("div", { className: "flex flex-wrap gap-3", children: [value.map((p, i) => (_jsxs("div", { className: "relative h-20 w-20 overflow-hidden rounded-[var(--radius-sm)] border border-line", children: [_jsx("img", { src: mediaUrl(p) ?? '', alt: "", className: "h-full w-full object-cover" }), _jsx("button", { type: "button", "aria-label": `${d.common.remove} ${i + 1}`, onClick: () => onChange(value.filter((x) => x !== p)), className: "absolute end-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-bg/90 text-ink shadow", children: _jsx(X, { size: 13, "aria-hidden": true }) })] }, p))), _jsx("button", { type: "button", disabled: busy || value.length >= 8, onClick: () => input.current?.click(), className: "grid h-20 w-20 place-items-center rounded-[var(--radius-sm)] border border-dashed border-line-strong text-muted hover:text-ink disabled:opacity-50", "aria-label": d.common.upload, children: busy ? _jsx(Loader2, { size: 18, className: "animate-spin", "aria-hidden": true }) : _jsx(ImagePlus, { size: 18, "aria-hidden": true }) }), _jsx("input", { ref: input, type: "file", multiple: true, accept: "image/jpeg,image/png,image/webp", className: "sr-only", tabIndex: -1, "aria-hidden": true, onChange: async (e) => {
                            const files = Array.from(e.target.files ?? []).slice(0, 8 - value.length);
                            e.target.value = '';
                            if (!files.length)
                                return;
                            setBusy(true);
                            const added = [];
                            for (const f of files) {
                                const res = await send(f, folder).catch(() => ({ ok: false, error: 'upload_failed' }));
                                if (res.ok)
                                    added.push(String(res.data));
                                else
                                    toast(adminError(d, res.error), 'error');
                            }
                            setBusy(false);
                            if (added.length)
                                onChange([...value, ...added]);
                        } })] })] }));
}
