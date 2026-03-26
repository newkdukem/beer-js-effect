/**
 * Example 06: Defects vs Expected Errors
 *
 * Effect distinguishes between:
 *   - Expected errors (failures): things you PLAN for - tracked in types
 *   - Unexpected errors (defects): BUGS - not tracked in types
 *
 * This is a crucial design decision that makes the type system practical.
 *
 * Run: bun examples/06-defects-vs-errors.ts
 */

import { Cause, Data, Effect } from "effect"

class InputError extends Data.TaggedError("InputError")<{
  readonly message: string
}> {}

// ============================================================
// Expected errors: tracked, recoverable
// ============================================================

const divide = (a: number, b: number): Effect.Effect<number, InputError> =>
  b === 0
    ? Effect.fail(new InputError({ message: "Division by zero" }))
    : Effect.succeed(a / b)

// The type tells you: can fail with InputError
// Callers are expected to handle this.

// ============================================================
// Defects: unexpected, NOT in the type signature
// ============================================================

// Effect.die - create a defect intentionally (for truly unexpected states)
const boom = Effect.die("This should never happen!")
//    ^? Effect<never, never, never>  - note: Error is `never`!

// Defects also happen when you throw inside Effect.sync
const oops = Effect.sync(() => {
  throw new Error("surprise!") // This becomes a defect
})
//    ^? Effect<never, never, never>  - no error tracked!

// ============================================================
// Why the distinction matters
// ============================================================

console.log("=== Expected error: catchable ===")

const r1 = await Effect.runPromise(
  divide(10, 0).pipe(
    Effect.catchTag("InputError", (e) =>
      Effect.succeed(`Handled: ${e.message}`)
    )
  )
)
console.log(r1) // "Handled: Division by zero"

console.log("\n=== Defect: NOT caught by catchAll ===")

const r2 = await Effect.runPromiseExit(
  oops.pipe(
    // catchAll only catches EXPECTED errors
    Effect.catchAll((e) => {
      console.log("This will NOT run for defects")
      return Effect.succeed("recovered")
    })
  )
)
console.log("Exit:", JSON.stringify(r2, null, 2))
// The defect passes through catchAll!

// ============================================================
// Catching defects when you need to
// ============================================================

console.log("\n=== Catching defects with Effect.catchAllCause ===")

const r3 = await Effect.runPromise(
  oops.pipe(
    Effect.catchAllCause((cause) => {
      if (Cause.isDieType(cause)) {
        console.log("  Caught a defect:\n", cause.defect)
        return Effect.succeed("recovered from defect")
      }
      return Effect.succeed("something else")
    })
  )
)
console.log(r3)

// ============================================================
// Converting between errors and defects
// ============================================================

console.log("\n=== Error → Defect (orDie) ===")

// Sometimes you want to say "if this fails, it's a bug, crash"
const mustNotFail = divide(10, 2).pipe(
  Effect.orDie // converts expected errors to defects
)
//    ^? Effect<number, never, never>  - error removed from type

const r4 = await Effect.runPromise(mustNotFail)
console.log("orDie (success):", r4)

console.log("\n=== Defect → Error (catchAllDefect) ===")

// Or you might want to catch defects and convert them to expected errors
class UnexpectedError extends Data.TaggedError("UnexpectedError")<{
  readonly detail: string
}> {}

const safeBoom = oops.pipe(
  Effect.catchAllDefect((defect) =>
    Effect.fail(new UnexpectedError({ detail: String(defect) }))
  )
)
//    ^? Effect<never, UnexpectedError, never>  - now it's tracked!

const r5 = await Effect.runPromise(
  safeBoom.pipe(
    Effect.catchTag("UnexpectedError", (e) =>
      Effect.succeed(`Converted defect: ${e.detail}`)
    )
  )
)
console.log(r5)

// ============================================================
// KEY TAKEAWAYS:
// ============================================================
// 1. Expected errors: in the type, caught by catchAll/catchTag
// 2. Defects: NOT in the type, represent bugs, pass through catchAll
// 3. Effect.die: create a defect manually
// 4. Effect.orDie: convert expected error → defect ("this must not fail")
// 5. Effect.catchAllDefect: convert defect → expected error
// 6. Effect.catchAllCause: catch EVERYTHING (errors + defects)
// 7. The split keeps your error types honest - only REAL business
//    errors appear in signatures, not "what if the CPU catches fire"
