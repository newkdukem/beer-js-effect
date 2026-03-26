/**
 * Example 07: Pipe and Composition
 *
 * Effect provides two styles for composing effects:
 *   1. pipe() - functional composition (like Unix pipes)
 *   2. Effect.gen - generator syntax (like async/await)
 *
 * You've seen generators. Now let's look at pipe.
 *
 * Run: bun examples/07-pipe-and-composition.ts
 */

import { Effect, pipe } from "effect"

// ============================================================
// pipe() - plain value pipelines
// ============================================================
console.log("=== Plain pipe ===")

const result = pipe(
  5,
  (x) => x * 2,     // 10
  (x) => x + 3,     // 13
  (x) => `result: ${x}` // "result: 13"
)
console.log(result)

// ============================================================
// .pipe() - the method version (available on all Effect values)
// ============================================================
console.log("\n=== Effect.map - transform success values ===")

const doubled = Effect.succeed(21).pipe(
  Effect.map((n) => n * 2)
)
console.log(await Effect.runPromise(doubled)) // 42

// ============================================================
// Effect.flatMap - chain effects together
// ============================================================
console.log("\n=== Effect.flatMap - chain effects ===")

const fetchThenParse = Effect.succeed("https://jsonplaceholder.typicode.com/users/1").pipe(
  Effect.flatMap((url) =>
    Effect.tryPromise(() => fetch(url))
  ),
  Effect.flatMap((res) =>
    Effect.tryPromise(() => res.json())
  ),
  Effect.map((json) => (json as any).name ?? "unknown")
)
console.log(await Effect.runPromise(fetchThenParse))

// ============================================================
// Effect.tap - side effects that don't change the value
// ============================================================
console.log("\n=== Effect.tap - side effects ===")

const withLogging = Effect.succeed(42).pipe(
  Effect.tap((n) => Effect.sync(() => console.log(`  [tap] got: ${n}`))),
  Effect.map((n) => n + 1),
  Effect.tap((n) => Effect.sync(() => console.log(`  [tap] now: ${n}`))),
)
const tapResult = await Effect.runPromise(withLogging)
console.log("Final:", tapResult) // 43

// ============================================================
// Effect.all - combine multiple independent effects
// ============================================================
console.log("\n=== Effect.all - combine effects ===")

const combined = Effect.all([
  Effect.succeed("hello"),
  Effect.succeed(42),
  Effect.succeed(true),
])
// ^? Effect<[string, number, boolean], never, never>

const [greeting, num, flag] = await Effect.runPromise(combined)
console.log("all (tuple):", greeting, num, flag)

// With an object (named results)
const named = Effect.all({
  name: Effect.succeed("Alice"),
  age: Effect.succeed(30),
  active: Effect.succeed(true),
})
// ^? Effect<{ name: string; age: number; active: boolean }, never, never>

const user = await Effect.runPromise(named)
console.log("all (object):", user)

// ============================================================
// Building a pipeline - the functional style
// ============================================================
console.log("\n=== Full pipeline example ===")

interface Beer {
  name: string
  style: string
  abv: number
}

const beers: Beer[] = [
  { name: "Hazy IPA", style: "IPA", abv: 6.5 },
  { name: "Pilsner", style: "Lager", abv: 4.5 },
  { name: "Imperial Stout", style: "Stout", abv: 10.2 },
  { name: "Session Pale", style: "Pale Ale", abv: 3.8 },
  { name: "Double IPA", style: "IPA", abv: 8.1 },
]

const findSessionBeers = pipe(
  Effect.succeed(beers),
  Effect.map((all) => all.filter((b) => b.abv < 5)),
  Effect.tap((session) =>
    Effect.sync(() => console.log(`  Found ${session.length} session beers`))
  ),
  Effect.map((session) => session.map((b) => `${b.name} (${b.abv}%)`)),
  Effect.map((names) => names.join(", "))
)

const sessionResult = await Effect.runPromise(findSessionBeers)
console.log("Session beers:", sessionResult)

// ============================================================
// Generator vs Pipe - same thing, different style
// ============================================================
console.log("\n=== Same logic, two styles ===")

// Pipe style
const pipeStyle = Effect.succeed(10).pipe(
  Effect.map((n) => n * 2),
  Effect.flatMap((n) =>
    n > 15 ? Effect.succeed(n) : Effect.fail("too small" as const)
  ),
  Effect.map((n) => `Answer: ${n}`)
)

// Generator style (equivalent)
const genStyle = Effect.gen(function* () {
  const n = yield* Effect.succeed(10)
  const doubled = n * 2
  if (doubled <= 15) return yield* Effect.fail("too small" as const)
  return `Answer: ${doubled}`
})

console.log("Pipe:", await Effect.runPromise(pipeStyle))
console.log("Gen: ", await Effect.runPromise(genStyle))

// ============================================================
// KEY TAKEAWAYS:
// ============================================================
// 1. pipe(): chain transformations left-to-right
// 2. Effect.map: transform success (like Array.map)
// 3. Effect.flatMap: chain to another Effect (like Promise.then)
// 4. Effect.tap: side effect, keeps original value
// 5. Effect.all: combine independent effects (tuple or object)
// 6. Generators and pipe are interchangeable - use what reads best
