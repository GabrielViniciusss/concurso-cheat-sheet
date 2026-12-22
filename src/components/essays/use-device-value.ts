"use client";

import { useCallback, useSyncExternalStore } from "react";

// A string kept in localStorage, read without a hydration mismatch (the server and the first render see null).
const EVENT = "device-value";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(EVENT, callback);
  };
}

export function readDeviceValue(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeDeviceValue(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage full or blocked: nothing else depends on it.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useDeviceValue(key: string): [string | null, (value: string | null) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => readDeviceValue(key),
    () => null,
  );
  const set = useCallback((next: string | null) => writeDeviceValue(key, next), [key]);
  return [value, set];
}
