/**
 * Example 02: The Effect Type
 *
 * The core of the library: Effect<Success, Error, Requirements>
 *
 * Run: bun examples/02-the-effect-type.ts
 */

import { Effect } from "effect"

// ============================================================
// Effect<Success, Error, Requirements>
// ============================================================
//
// Think of it like a supercharged Promise:
//
//   Promise<T>                      - can resolve with T, can reject with... who knows
//   Effect<Success, Error, Deps>    - succeeds with Success, fails with Error, needs Deps
//
// Defaults:
//   Error = never        → cannot fail
//   Requirements = never → no dependencies needed

// --- Creating Effects ---

// An effect that always succeeds with 42
const succeed = Effect.succeed(42)
//    ^? Effect<number, never, never>

// An effect that always fails with a string
const fail = Effect.fail("something went wrong")
//    ^? Effect<never, string, never>

// Wrapping a sync side-effect (must not throw!)
const log = Effect.sync(() => {
  console.log("Hello from Effect!")
  return "logged"
})
//    ^? Effect<string, never, never>

// Wrapping something that might throw
const parse = Effect.try(() => JSON.parse('{"valid": true}'))
//    ^? Effect<any, UnknownException, never>

// Wrapping a Promise
const delayed = Effect.promise<string>(
  () => new Promise((resolve) => setTimeout(() => resolve("done!"), 1000))
)
//    ^? Effect<string, never, never>

// ============================================================
// CRITICAL CONCEPT: Effects are LAZY
// ============================================================
// Nothing above has executed yet! Effects are descriptions of
// programs, like a recipe. You must explicitly "run" them.

// --- Running Effects ---

// runSync: for effects that are synchronous and cannot fail
const value = Effect.runSync(succeed)
console.log("runSync result:", value) // 42

// runSync on a side-effect
Effect.runSync(log) // prints "Hello from Effect!"

// runPromise: for async effects (returns a Promise)
const main = async () => {
  const result = await Effect.runPromise(delayed)
  console.log("runPromise result:", result) // "done!"

  // runPromise on a failing effect REJECTS the promise
  try {
    await Effect.runPromise(fail)
  } catch (e) {
    console.log("runPromise caught:", e) // the error
  }
}

await main()

// ============================================================
// KEY TAKEAWAYS:
// ============================================================
// 1. Effect<Success, Error, Requirements> tracks everything in types
// 2. Effects are LAZY - creating one does nothing, running one does
// 3. Use Effect.succeed, Effect.fail, Effect.sync, Effect.try, etc.
// 4. Run with Effect.runSync (sync) or Effect.runPromise (async)
