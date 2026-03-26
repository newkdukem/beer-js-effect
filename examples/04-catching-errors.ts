/**
 * Example 04: Catching and Recovering from Errors
 *
 * Effect gives you surgical precision for error recovery.
 * You can catch ALL errors, specific errors by tag, or convert
 * errors to values for manual handling.
 *
 * Run: bun examples/04-catching-errors.ts
 */

import { Data, Effect, Either } from "effect"

// --- Error types ---
class DbError extends Data.TaggedError("DbError")<{
  readonly table: string
}> {}

class NotFoundError extends Data.TaggedError("NotFoundError")<{
  readonly id: number
}> {}

class ValidationError extends Data.TaggedError("ValidationError")<{
  readonly field: string
  readonly message: string
}> {}

// --- A function that can fail multiple ways ---
const getUser = (id: number) =>
  Effect.gen(function* () {
    if (id < 0)
      return yield* Effect.fail(
        new ValidationError({ field: "id", message: "must be positive" })
      )
    if (id === 0)
      return yield* Effect.fail(new DbError({ table: "users" }))
    if (id > 100)
      return yield* Effect.fail(new NotFoundError({ id }))

    return { id, name: "Alice", role: "admin" as const }
  })

// ============================================================
// catchAll - catch every error (the nuclear option)
// ============================================================
console.log("=== catchAll ===")

const withCatchAll = getUser(0).pipe(
  Effect.catchAll((error) =>
    // error: DbError | NotFoundError | ValidationError
    Effect.succeed({ id: 0, name: "fallback", role: "guest" as const })
  )
)
// Result type: Effect<{ id, name, role }, never, never>
// Error type is now `never` - all errors handled!

const r1 = await Effect.runPromise(withCatchAll)
console.log("catchAll result:", r1)

// ============================================================
// catchTag - catch ONE specific error by its _tag
// ============================================================
console.log("\n=== catchTag ===")

const withCatchTag = getUser(999).pipe(
  Effect.catchTag("NotFoundError", (error) =>
    // error is narrowed to NotFoundError only
    Effect.succeed({ id: error.id, name: "unknown", role: "guest" as const })
  )
)
// Result: Effect<..., DbError | ValidationError, never>
// Only NotFoundError is removed from the error channel!

const r2 = await Effect.runPromise(withCatchTag)
console.log("catchTag result:", r2)

// ============================================================
// catchTags - catch MULTIPLE specific errors at once
// ============================================================
console.log("\n=== catchTags ===")

const withCatchTags = getUser(-5).pipe(
  Effect.catchTags({
    NotFoundError: (e) =>
      Effect.succeed(`User ${e.id} not found, using default`),
    ValidationError: (e) =>
      Effect.succeed(`Invalid ${e.field}: ${e.message}`),
    // DbError is NOT handled - stays in error channel
  })
)
// Result: Effect<string | { id, name, role }, DbError, never>

const r3 = await Effect.runPromise(withCatchTags)
console.log("catchTags result:", r3)

// ============================================================
// Effect.either - convert to Either<Error, Success> for manual handling
// ============================================================
console.log("\n=== Effect.either ===")

const asEither = Effect.gen(function* () {
  const result = yield* Effect.either(getUser(999))
  //    ^? Either<NotFoundError | DbError | ValidationError, { id, name, role }>

  if (Either.isLeft(result)) {
    console.log(`  Got error: [${result.left._tag}]`)
    return "handled"
  }

  console.log(`  Got user: ${result.right.name}`)
  return result.right.name
})

const r4 = await Effect.runPromise(asEither)
console.log("either result:", r4)

// ============================================================
// Retry + error recovery composition
// ============================================================
console.log("\n=== Composing recovery strategies ===")

let attempts = 0
const flaky = Effect.gen(function* () {
  attempts++
  if (attempts < 3) {
    return yield* Effect.fail(new DbError({ table: "users" }))
  }
  return { id: 1, name: "Finally!" }
})

const withRetry = flaky.pipe(
  // Retry up to 2 times on failure
  Effect.retry({ times: 2 }),
  // If still failing after retries, fall back
  Effect.catchTag("DbError", () =>
    Effect.succeed({ id: 0, name: "gave up" })
  )
)

const r5 = await Effect.runPromise(withRetry)
console.log(`Retry result (after ${attempts} attempts):`, r5)

// ============================================================
// KEY TAKEAWAYS:
// ============================================================
// 1. catchAll: handles everything, error type becomes `never`
// 2. catchTag: surgically handles ONE error, removes it from the type
// 3. catchTags: handles multiple errors by tag in one call
// 4. Effect.either: converts errors to values for manual branching
// 5. These compose beautifully with retry and other operators
// 6. The TYPE SYSTEM tracks which errors are still unhandled!
