/** Small device-local preferences (localStorage on web; in-memory elsewhere). Never secrets. */
const mem = new Map<string, string>();

function store(): Storage | null {
  try {
    return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
  } catch {
    return null;
  }
}

export function getPref(key: string, fallback: string): string {
  return store()?.getItem(`rushjr.${key}`) ?? mem.get(key) ?? fallback;
}

export function setPref(key: string, value: string): void {
  mem.set(key, value);
  store()?.setItem(`rushjr.${key}`, value);
}
