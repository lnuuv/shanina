const BASE = 'http://same-site.invalid';
/**
 * Only same-site relative paths are accepted as a redirect target (no open redirects).
 * Rejects protocol-relative URLs (//host), backslashes and control characters (browsers strip
 * tab/newline, so "/\t/evil.com" would otherwise become "//evil.com"), then re-parses to be sure.
 */
export function safeNext(raw, fallback) {
    if (typeof raw !== 'string' || !raw.startsWith('/') || /[\\\u0000-\u001f\u007f]/.test(raw))
        return fallback;
    try {
        const u = new URL(raw, BASE);
        return u.origin === BASE ? u.pathname + u.search + u.hash : fallback;
    }
    catch {
        return fallback;
    }
}
