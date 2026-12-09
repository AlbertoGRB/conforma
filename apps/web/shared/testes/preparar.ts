import { afterEach } from "vitest";

// Os testes de servidor rodam em node; só quem pede jsdom ganha o Testing Library.
if (typeof document !== "undefined") {
  await import("@testing-library/jest-dom/vitest");
  const { cleanup } = await import("@testing-library/react");
  afterEach(() => cleanup());
}
