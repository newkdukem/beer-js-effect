/**
 * Example 05: Error Accumulation
 *
 * By default, Effect short-circuits on the first error (like throwing).
 * But sometimes you want to collect ALL errors - form validation,
 * batch processing, etc. Effect has first-class support for this.
 *
 * Run: bun examples/05-error-accumulation.ts
 */

import { Cause, Data, Effect } from "effect"

class FieldError extends Data.TaggedError("FieldError")<{
  readonly field: string
  readonly message: string
}> {}

// ============================================================
// Scenario: Validate a user registration form
// ============================================================

const validateName = (name: string) =>
  name.length >= 2
    ? Effect.succeed(name)
    : Effect.fail(new FieldError({ field: "name", message: "must be at least 2 chars" }))

const validateEmail = (email: string) =>
  email.includes("@")
    ? Effect.succeed(email)
    : Effect.fail(new FieldError({ field: "email", message: "must contain @" }))

const validateAge = (age: number) =>
  age >= 18
    ? Effect.succeed(age)
    : Effect.fail(new FieldError({ field: "age", message: "must be 18+" }))

const validatePassword = (pw: string) =>
  pw.length >= 8
    ? Effect.succeed(pw)
    : Effect.fail(new FieldError({ field: "password", message: "must be 8+ chars" }))

// ============================================================
// Default behavior: short-circuit (stops at first error)
// ============================================================
console.log("=== Short-circuit (default) ===")

const shortCircuit = Effect.gen(function* () {
  const name = yield* validateName("")       // fails here
  const email = yield* validateEmail("bad")  // never reached
  const age = yield* validateAge(15)         // never reached
  const pw = yield* validatePassword("123")  // never reached
  return { name, email, age, pw }
})

const r1 = await Effect.runPromise(
  shortCircuit.pipe(
    Effect.catchAll((e) => Effect.succeed(`Stopped at: ${e.field} - ${e.message}`))
  )
)
console.log(r1) // Only shows the name error

// ============================================================
// Effect.all({ mode: "validate" }): like Effect.all but accumulates errors
// ============================================================
console.log("\n=== Effect.all with { mode: 'validate' } ===")

const allValidations = Effect.all(
  [
    validateName(""),
    validateEmail("bad"),
    validateAge(15),
    validatePassword("123"),
  ],
  { mode: "validate" }  // <-- the magic flag!
)

const r2 = await Effect.runPromiseExit(allValidations)
console.log(JSON.stringify(r2, null, 2))
// All 4 errors are collected!

// ============================================================
// Effect.validateAll: process a collection, accumulate errors
// ============================================================
console.log("\n=== Effect.validateAll ===")

const userIds = [1, -3, 5, -7, 10, -2]

const validateId = (id: number) =>
  id > 0
    ? Effect.succeed(id)
    : Effect.fail(`ID ${id} is negative`)

// validateAll runs ALL items and collects both successes and failures
const batchResult = Effect.validateAll(userIds, validateId)

const r3 = await Effect.runPromiseExit(batchResult)
console.log(JSON.stringify(r3, null, 2))

// ============================================================
// Effect.partition: keep BOTH successes AND failures
// ============================================================
console.log("\n=== Effect.partition ===")

const partitioned = Effect.gen(function* () {
  const [failures, successes] = yield* Effect.partition(
    userIds,
    (id) =>
      id > 0
        ? Effect.succeed({ id, status: "valid" })
        : Effect.fail({ id, reason: "negative" })
  )

  console.log("  Successes:", successes)
  console.log("  Failures:", failures)

  return { valid: successes.length, invalid: failures.length }
})

const r4 = await Effect.runPromise(partitioned)
console.log("Summary:", r4)

// ============================================================
// Practical example: Form validation with accumulated errors
// ============================================================
console.log("\n=== Practical: Form validation ===")

interface RegistrationForm {
  name: string
  email: string
  age: number
  password: string
}

const validateForm = (form: RegistrationForm) =>
  Effect.all(
    {
      name: validateName(form.name),
      email: validateEmail(form.email),
      age: validateAge(form.age),
      password: validatePassword(form.password),
    },
    { mode: "validate" }
  )

// A form with multiple problems
const badForm: RegistrationForm = {
  name: "A",
  email: "not-an-email",
  age: 16,
  password: "short",
}

const formResult = await Effect.runPromiseExit(validateForm(badForm))

if (formResult._tag === "Failure") {
  console.log("Form validation failed!")
  // In validate mode with a struct, the failure is an object
  // where each key maps to Option<FieldError>
  const failures = (formResult.cause as any).error as Record<string, any>
  for (const [key, opt] of Object.entries(failures)) {
    if (opt._tag === "Some") {
      console.log(`  ✗ ${opt.value.field}: ${opt.value.message}`)
    }
  }
} else {
  console.log("Form is valid:", formResult.value)
}

// Now validate a good form
console.log("\n--- Good form ---")
const goodForm: RegistrationForm = {
  name: "Alice",
  email: "alice@example.com",
  age: 25,
  password: "supersecret123",
}

const goodResult = await Effect.runPromiseExit(validateForm(goodForm))
if (goodResult._tag === "Success") {
  console.log("Form is valid:", goodResult.value)
}

// ============================================================
// KEY TAKEAWAYS:
// ============================================================
// 1. Default: short-circuit on first error (like throw)
// 2. Effect.all({ mode: "validate" }): run all, collect all errors
// 3. Effect.validateAll: process a list, accumulate errors
// 4. Effect.partition: split results into successes AND failures
// 5. Perfect for form validation, batch processing, data pipelines
