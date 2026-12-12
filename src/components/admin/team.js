'use client';
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useTransition } from 'react';
import { useRouter } from '@/lib/compat/navigation';
import { Loader2, UserPlus } from 'lucide-react';
import { createTeamMember } from '@/app/actions/admin';
import { adminError } from '@/lib/i18n/admin';
import { useAdmin } from './provider';
import { useMutation } from './use-mutation';
import { Dialog } from './controls';
const ROLES = ['admin', 'staff', 'warehouse'];
export function RoleEditor({ userId, roles, self }) {
    const { d } = useAdmin();
    const { run, busy } = useMutation();
    const [sel, setSel] = useState(roles);
    const dirty = sel.slice().sort().join() !== roles.slice().sort().join();
    return (_jsxs("div", { className: "flex flex-wrap items-center gap-x-4 gap-y-2", children: [ROLES.map((r) => (_jsxs("label", { className: "flex items-center gap-1.5 text-sm", title: d.team.roleHelp[r], children: [_jsx("input", { type: "checkbox", checked: sel.includes(r), disabled: busy, className: "h-4 w-4 accent-[var(--brand)]", onChange: (e) => setSel((s) => (e.target.checked ? [...s, r] : s.filter((x) => x !== r))) }), d.roles[r]] }, r))), _jsxs("button", { type: "button", disabled: !dirty || busy, className: "btn btn-secondary btn-sm", onClick: () => {
                    if (sel.length === 0 && !window.confirm(`${d.team.removeAccess}\n${d.common.areYouSure}`))
                        return;
                    if (self && roles.includes('admin') && !sel.includes('admin') && !window.confirm(d.common.areYouSure))
                        return;
                    run('setStaffRoles', { p_user_id: userId, p_roles: sel });
                }, children: [busy && _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }), sel.length === 0 ? d.team.removeAccess : d.common.save] })] }));
}
export function AddMember({ serviceReady }) {
    const { d, toast } = useAdmin();
    const router = useRouter();
    const [pending, start] = useTransition();
    const [roles, setRoles] = useState(['staff']);
    if (!serviceReady)
        return _jsx("p", { className: "max-w-md rounded-[var(--radius-sm)] bg-warning-soft px-3 py-2 text-xs text-warning", children: d.team.serviceMissing });
    return (_jsx(Dialog, { title: d.team.invite, trigger: (open) => _jsxs("button", { type: "button", onClick: open, className: "btn btn-primary btn-sm", children: [_jsx(UserPlus, { size: 15, "aria-hidden": true }), d.team.invite] }), children: (close) => (_jsxs("form", { className: "grid gap-4", onSubmit: (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                start(async () => {
                    const res = await createTeamMember({ email: String(f.get('email')), password: String(f.get('password')), full_name: String(f.get('full_name')), roles });
                    if (!res.ok) {
                        toast(adminError(d, res.error), 'error');
                        return;
                    }
                    toast(d.team.created);
                    close();
                    router.refresh();
                });
            }, children: [_jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.team.fullName }), _jsx("input", { name: "full_name", required: true, maxLength: 100, className: "input a-input" })] }), _jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.team.email }), _jsx("input", { name: "email", type: "email", required: true, dir: "ltr", autoComplete: "off", className: "input a-input" })] }), _jsxs("label", { children: [_jsx("span", { className: "a-label", children: d.team.password }), _jsx("input", { name: "password", type: "text", required: true, minLength: 10, maxLength: 72, dir: "ltr", autoComplete: "new-password", className: "input a-input font-mono" })] }), _jsxs("fieldset", { children: [_jsx("legend", { className: "a-label", children: d.team.roles }), _jsx("div", { className: "space-y-2", children: ROLES.map((r) => (_jsxs("label", { className: "flex items-start gap-2.5 text-sm", children: [_jsx("input", { type: "checkbox", checked: roles.includes(r), onChange: (e) => setRoles((s) => (e.target.checked ? [...s, r] : s.filter((x) => x !== r))), className: "mt-0.5 h-4 w-4 accent-[var(--brand)]" }), _jsxs("span", { children: [d.roles[r], _jsx("span", { className: "block text-xs text-muted", children: d.team.roleHelp[r] })] })] }, r))) })] }), _jsxs("div", { className: "flex justify-end gap-2", children: [_jsx("button", { type: "button", onClick: close, className: "btn btn-ghost btn-sm", children: d.common.cancel }), _jsxs("button", { className: "btn btn-primary btn-sm", disabled: pending || roles.length === 0, children: [pending && _jsx(Loader2, { size: 14, className: "animate-spin", "aria-hidden": true }), d.team.invite] })] })] })) }));
}
