import '@testing-library/jest-dom/vitest';

/**
 * Newer Node versions define their own global `localStorage` that is unusable
 * without --localstorage-file and shadows jsdom's. Install a working in-memory
 * Storage so tests can assert that nothing auth-related is ever persisted (D11).
 */
class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  get length(): number {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.store.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
  [name: string]: unknown;
}

function storageWorks(name: 'localStorage' | 'sessionStorage'): boolean {
  try {
    return typeof globalThis[name]?.setItem === 'function';
  } catch {
    return false;
  }
}

for (const name of ['localStorage', 'sessionStorage'] as const) {
  if (!storageWorks(name)) {
    Object.defineProperty(globalThis, name, { configurable: true, value: new MemoryStorage() });
  }
}

/** Recharts' ResponsiveContainer needs ResizeObserver, which jsdom does not provide. */
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  };
}
