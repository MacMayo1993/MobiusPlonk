/** Send a message through the share sheet, or copy it where there is none. */
export async function shareText(text: string, note: (text: string) => void): Promise<void> {
  try {
    if (navigator.share) {
      await navigator.share({ text });
      return;
    }
    await navigator.clipboard.writeText(text);
    note('Result copied. Paste it anywhere.');
  } catch (error) {
    // Closing the share sheet is not a failure.
    if (error instanceof DOMException && error.name === 'AbortError') return;
    note('Sharing did not work here.');
  }
}
