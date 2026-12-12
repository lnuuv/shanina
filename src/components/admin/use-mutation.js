'use client';
import { useCallback, useState, useTransition } from 'react';
import { useRouter } from '@/lib/compat/navigation';
import { mutate } from '@/app/actions/admin';
import { adminError } from '@/lib/i18n/admin';
import { useAdmin } from './provider';
/** Runs a whitelisted dashboard write, reports the outcome and refreshes server data. */
export function useMutation() {
    const router = useRouter();
    const { d, toast } = useAdmin();
    const [busy, setBusy] = useState(false);
    const [, start] = useTransition();
    const run = useCallback(async (op, args = {}, opts = {}) => {
        setBusy(true);
        try {
            const res = await mutate(op, args);
            if (!res.ok) {
                toast(adminError(d, res.error), 'error');
                return null;
            }
            if (opts.success !== false)
                toast(opts.success ?? d.common.saved);
            start(() => router.refresh());
            return res;
        }
        catch {
            toast(d.errors.generic, 'error');
            return null;
        }
        finally {
            setBusy(false);
        }
    }, [d, router, toast]);
    return { run, busy };
}
