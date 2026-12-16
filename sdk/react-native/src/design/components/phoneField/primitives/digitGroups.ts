/** Spaces digits by groups: "670000000" with [1, 2, 2, 2, 2] is "6 70 00 00 00". */
export function groupDigits(digits: string, groups: readonly number[]): string {
  const out: string[] = [];
  let i = 0;
  for (const g of groups) {
    if (i >= digits.length) break;
    out.push(digits.slice(i, i + g));
    i += g;
  }
  return out.join(' ') + digits.slice(i);
}

/**
 * The digits after an edit of `shown`. Deleting one of the spaces the field added deletes the
 * digit before it: otherwise the space would come back and backspace would seem stuck.
 */
export function editedDigits(shown: string, next: string): string {
  const digits = next.replace(/\D/g, '');
  if (next.length !== shown.length - 1 || digits !== shown.replace(/\D/g, '')) return digits;
  let at = 0;
  while (shown[at] === next[at]) at++;
  const before = shown.slice(0, at).replace(/\D/g, '').length;
  return digits.slice(0, before - 1) + digits.slice(before);
}
