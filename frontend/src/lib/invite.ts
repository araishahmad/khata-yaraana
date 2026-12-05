// Invite links and codes for sharing a group.

/** "K7QM4XRP" -> "K7QM-4XRP" (easier to read out and type). */
export const formatInviteCode = (code: string) => (code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code);

/** Accepts a bare code ("k7qm-4xrp") or a pasted invite link, returns "K7QM4XRP" or null. */
export function parseInviteInput(input: string): string | null {
  const fromLink = /#\/join\/([A-Za-z0-9-]+)/.exec(input);
  const raw = (fromLink ? fromLink[1] : input).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return raw.length === 8 ? raw : null;
}

/**
 * The shareable link. Built from wherever the app is being served, so it is
 * correct on localhost and on your live domain without any configuration.
 */
export const inviteLink = (code: string) => `${window.location.origin}${window.location.pathname}#/join/${code}`;

export const inviteMessage = (groupName: string, code: string) =>
  `Join “${groupName}” on KhataYaarana so we can split expenses together: ${inviteLink(code)} (invite code ${formatInviteCode(code)})`;

/** Copies text, falling back to the older API where the Clipboard API isn't available (plain http). */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the fallback
  }
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.appendChild(field);
  field.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  field.remove();
  return ok;
}
