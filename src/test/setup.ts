import "@testing-library/jest-dom";
import { afterEach } from "vitest";

afterEach(() => {
  if (typeof window !== "undefined") window.sessionStorage.clear();
});

if (typeof window !== "undefined") Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
