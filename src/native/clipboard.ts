/** Copies text. Throws when the system refuses, so the caller never says "copied" when it was not. */
export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {
    // WebKitGTK can refuse the clipboard API; the old way still works there.
  }
  const el = document.createElement('textarea');
  el.value = text;
  el.style.position = 'fixed';
  el.style.opacity = '0';
  document.body.appendChild(el);
  el.select();
  const ok = document.execCommand?.('copy');
  el.remove();
  if (!ok) throw new Error('The text could not be copied. Select it and copy it by hand.');
}
