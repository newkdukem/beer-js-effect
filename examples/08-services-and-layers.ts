/**
 * Example 08: Services and Layers (Dependency Injection)
 *
 * Effect has built-in, type-safe dependency injection.
 * If your effect needs a database, an HTTP client, or a logger -
 * it shows up in the type signature as Requirements.
 *
 * Run: bun examples/08-services-and-layers.ts
 */

import { Context, Data, Effect, Layer } from "effect"

// ============================================================
// Step 1: Define service interfaces
// ============================================================

// A service is defined with Context.Tag - it's like an interface ID.

class BeerRepository extends Context.Tag("BeerRepository")<
  BeerRepository,
  {
    readonly getAll: Effect.Effect<Beer[]>
    readonly getByStyle: (style: string) => Effect.Effect<Beer[], BeerDbError>
  }
>() {}

class Logger extends Context.Tag("Logger")<
  Logger,
  {
    readonly info: (msg: string) => Effect.Effect<void>
    readonly error: (msg: string) => Effect.Effect<void>
  }
>() {}

interface Beer {
  name: string
  style: string
  abv: number
}

class BeerDbError extends Data.TaggedError("BeerDbError")<{
  readonly reason: string
}> {}

// ============================================================
// Step 2: Write business logic using services
// ============================================================

// This program USES services but doesn't know how they're implemented.
// The Requirements type parameter tracks what's needed.

const getSessionIPAs = Effect.gen(function* () {
  const repo = yield* BeerRepository  // "give me the BeerRepository"
  const logger = yield* Logger        // "give me the Logger"

  yield* logger.info("Fetching IPAs...")
  const ipas = yield* repo.getByStyle("IPA")

  const session = ipas.filter((b) => b.abv < 5)
  yield* logger.info(`Found ${session.length} session IPAs`)

  return session
})

// Hover over this type:
// Effect<Beer[], BeerDbError, BeerRepository | Logger>
//                              ^^^^^^^^^^^^^^^^^^^^^^^ Requirements!

// ============================================================
// Step 3: Create implementations (Layers)
// ============================================================

// A Layer<ProvidedService, Error, Dependencies> constructs a service.

const fakeBeerData: Beer[] = [
  { name: "Hazy Session IPA", style: "IPA", abv: 4.2 },
  { name: "West Coast IPA", style: "IPA", abv: 6.8 },
  { name: "Micro IPA", style: "IPA", abv: 2.8 },
  { name: "Pilsner Urquell", style: "Lager", abv: 4.4 },
  { name: "Breakfast Stout", style: "Stout", abv: 8.3 },
]

const BeerRepositoryLive = Layer.succeed(BeerRepository, {
  getAll: Effect.succeed(fakeBeerData),
  getByStyle: (style: string) => {
    const filtered = fakeBeerData.filter((b) => b.style === style)
    return filtered.length > 0
      ? Effect.succeed(filtered)
      : Effect.fail(new BeerDbError({ reason: `No beers of style: ${style}` }))
  },
})

const LoggerLive = Layer.succeed(Logger, {
  info: (msg: string) =>
    Effect.sync(() => console.log(`  [INFO] ${msg}`)),
  error: (msg: string) =>
    Effect.sync(() => console.error(`  [ERROR] ${msg}`)),
})

// Merge layers together
const AppLive = Layer.merge(BeerRepositoryLive, LoggerLive)

// ============================================================
// Step 4: Provide the layer and run
// ============================================================
console.log("=== With real implementation ===")

const runnable = getSessionIPAs.pipe(
  Effect.provide(AppLive)
)
// ^? Effect<Beer[], BeerDbError, never>
// Requirements is now `never` - all dependencies satisfied!

const result = await Effect.runPromise(runnable)
console.log("Session IPAs:", result)

// ============================================================
// Step 5: Swap implementations for testing!
// ============================================================
console.log("\n=== With test implementation ===")

const BeerRepositoryTest = Layer.succeed(BeerRepository, {
  getAll: Effect.succeed([]),
  getByStyle: (_style: string) =>
    Effect.succeed([
      { name: "Test IPA", style: "IPA", abv: 3.5 },
    ]),
})

const LoggerTest = Layer.succeed(Logger, {
  info: (_msg: string) => Effect.void,   // silent
  error: (_msg: string) => Effect.void,  // silent
})

const TestLive = Layer.merge(BeerRepositoryTest, LoggerTest)

const testResult = await Effect.runPromise(
  getSessionIPAs.pipe(Effect.provide(TestLive))
)
console.log("Test result:", testResult)

// ============================================================
// Error handling composes with DI
// ============================================================
console.log("\n=== Service + error handling ===")

const getStouts = Effect.gen(function* () {
  const repo = yield* BeerRepository
  const logger = yield* Logger

  const stouts = yield* repo.getByStyle("Sour") // No sours in our data!
  yield* logger.info(`Found ${stouts.length} sours`)
  return stouts
})

const withRecovery = getStouts.pipe(
  Effect.catchTag("BeerDbError", (e) =>
    Effect.succeed([] as Beer[]).pipe(
      Effect.tap(() =>
        Effect.gen(function* () {
          const logger = yield* Logger
          yield* logger.error(`DB error: ${e.reason}, returning empty`)
        })
      )
    )
  ),
  Effect.provide(AppLive)
)

const stoutResult = await Effect.runPromise(withRecovery)
console.log("Sour result:", stoutResult)

// ============================================================
// KEY TAKEAWAYS:
// ============================================================
// 1. Context.Tag defines a service interface
// 2. Using `yield* MyService` adds it to Requirements
// 3. Layer.succeed creates a simple implementation
// 4. Layer.merge combines layers
// 5. Effect.provide satisfies requirements (Requirements → never)
// 6. Swap layers for testing - same business logic, different impl
// 7. The compiler REFUSES to run until all Requirements are provided
