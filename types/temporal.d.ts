/**
 * Node 26 has Temporal built in at runtime, but the TS lib for this build
 * doesn't declare it yet. Minimal surface used by the federation mapping.
 */
declare namespace Temporal {
  class Instant {
    static from(value: string | Instant): Instant;
    static compare(a: Instant, b: Instant): number;
    toString(): string;
  }
  namespace Now {
    function instant(): Instant;
  }
}
