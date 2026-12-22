/** Remembers which invite link a family opened while they sign up and make a player card. */
export const JOIN_COOKIE = "wz_join";

export const isInviteCode = (c: string | null | undefined): c is string => !!c && /^[A-Z0-9]{8}$/.test(c);

/** The link a coach shares. Uses the site's public address when set, else the current one. */
export function inviteUrl(base: string, code: string) {
  return `${base.replace(/\/$/, "")}/join/${code}`;
}
