/** The invite code a family opened before making a player card, so they land back on it afterwards. */
let pending: string | null = null;
export const setPendingJoin = (code: string | null) => { pending = code; };
export const takePendingJoin = () => { const c = pending; pending = null; return c; };
export const isInviteCode = (c: string | null | undefined): c is string => !!c && /^[A-Z0-9]{8}$/.test(c);
