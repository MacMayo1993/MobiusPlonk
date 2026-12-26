/** Finds out whether a newer version of the game has been deployed than the one running. */

/** The hashed files a built page loads. Empty for the dev server, whose files have no hashes. */
export function builtFiles(html: string): string[] {
  return [...html.matchAll(/(?:src|href)="[^"]*?(assets\/[^"?#]+)"/g)].map((m) => m[1]!);
}

/** A page is newer when it loads a file this one never did. */
export function isNewer(running: ReadonlySet<string>, html: string): boolean {
  return running.size > 0 && builtFiles(html).some((file) => !running.has(file));
}

/** Returning to the tab over and over asks at most this often. */
const EVERY_MS = 60_000;

export interface FreshBuild {
  readonly ready: boolean;
  /** Ask the server, unless it was asked a moment ago or an update is already known. */
  check(): void;
}

export function createFreshBuild(
  running: ReadonlySet<string>,
  fetchPage: () => Promise<string>,
  onReady: () => void,
  now: () => number = Date.now,
): FreshBuild {
  let ready = false;
  let asked = -Infinity;
  return {
    get ready() {
      return ready;
    },
    check() {
      if (ready || running.size === 0 || now() - asked < EVERY_MS) return;
      asked = now();
      fetchPage().then(
        (html) => {
          if (ready || !isNewer(running, html)) return;
          ready = true;
          onReady();
        },
        // Offline, or mid-deploy. The next return to the tab asks again.
        () => {},
      );
    },
  };
}

/**
 * Fetch the page itself past the browser's copy. 'reload' also replaces that copy, so the reload that
 * follows cannot bring the old version back.
 */
export async function fetchThisPage(): Promise<string> {
  const response = await fetch(window.location.href.split('#')[0]!, { cache: 'reload' });
  if (!response.ok) throw new Error('No page: ' + response.status);
  return response.text();
}
