# Effect for TypeScript Developers

### Beer.js - Exhaustive Error Handling with Effect-TS

---

## Agenda (~60 minutes)

| Time    | Topic                              | Example       |
|---------|------------------------------------|---------------|
| 0:00    | Why Effect? The problem with TS    | `01-why-effect.ts` |
| 0:08    | The Effect type                    | `02-the-effect-type.ts` |
| 0:16    | Typed errors with TaggedError      | `03-typed-errors.ts` |
| 0:26    | Catching & recovering from errors  | `04-catching-errors.ts` |
| 0:36    | Error accumulation                 | `05-error-accumulation.ts` |
| 0:44    | Defects vs expected errors         | `06-defects-vs-errors.ts` |
| 0:50    | Pipe & composition                 | `07-pipe-and-composition.ts` |
| 0:55    | Services & dependency injection    | `08-services-and-layers.ts` |
| 0:58    | Real-world example                 | `09-real-world-example.ts` |

All examples: `bun examples/XX-name.ts`

---

## 1. Why Effect? (8 min)

### The Problem

TypeScript has a gaping hole: **errors are invisible in the type system**.

```typescript
async function fetchUser(id: number): Promise<User> {
  const res = await fetch(`/api/users/${id}`)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}
```

**What the type says:** `Promise<User>`
**What actually happens:** Can throw `NetworkError`, `HttpError`, `SyntaxError`, `TypeError`...

**None of this is in the signature.** The caller has zero information about what can fail.

### The "Fix" - try/catch

```typescript
try {
  const user = await fetchUser(1)
} catch (e) {
  // e is `unknown`. Good luck!
}
```

### The Root Issues

1. **`throw` is invisible** - not in function signatures
2. **`catch` gives `unknown`** - no compiler help
3. **No forced handling** - callers can ignore errors entirely
4. **Reading code is required** - can't know failures from types alone

> **Demo:** `bun examples/01-why-effect.ts`

---

## 2. The Effect Type (8 min)

### `Effect<Success, Error, Requirements>`

Think of it as a **supercharged Promise**:

| | Promise | Effect |
|---|---|---|
| **Success** | `Promise<T>` | ✅ `Success` type param |
| **Error** | 🤷 `unknown` | ✅ `Error` type param |
| **Dependencies** | ❌ implicit | ✅ `Requirements` type param |
| **Execution** | Eager (runs immediately) | Lazy (runs when you say so) |

### Defaults

- `Error = never` → **cannot fail**
- `Requirements = never` → **no dependencies needed**

### Creating Effects

```typescript
Effect.succeed(42)                    // Effect<number, never, never>
Effect.fail("boom")                   // Effect<never, string, never>
Effect.sync(() => console.log("hi"))  // Effect<void, never, never>
Effect.try(() => JSON.parse(input))   // Effect<any, UnknownException, never>
Effect.promise(() => fetch(url))      // Effect<Response, never, never>
Effect.tryPromise(() => fetch(url))   // Effect<Response, UnknownException, never>
```

### Running Effects

```typescript
Effect.runSync(myEffect)        // sync only, throws on failure
Effect.runPromise(myEffect)     // async, returns Promise
Effect.runPromiseExit(myEffect) // async, returns Exit (no throw)
```

### Key Insight: Effects Are Lazy

Nothing executes until you **explicitly run** an effect. Creating an effect is like writing a recipe - running it is like cooking.

> **Demo:** `bun examples/02-the-effect-type.ts`

---

## 3. Typed Errors - The Star of the Show (10 min)

### `Data.TaggedError` - Define Your Error Types

```typescript
class NetworkError extends Data.TaggedError("NetworkError")<{
  readonly url: string
  readonly cause: string
}> {}

class HttpError extends Data.TaggedError("HttpError")<{
  readonly status: number
}> {}
```

Each error gets:
- A `_tag` discriminant (for pattern matching)
- Structural equality (for free)
- A nice `toString()`

### Errors in Function Signatures

```typescript
const fetchUrl = (url: string): Effect<Response, NetworkError> =>
  Effect.tryPromise({
    try: () => fetch(url),
    catch: (e) => new NetworkError({ url, cause: String(e) }),
  })
```

**The type tells the caller:** "This can fail with `NetworkError`."

### Errors Accumulate Automatically

```typescript
const fetchUser = (id: number) =>
  Effect.gen(function* () {
    const response = yield* fetchUrl(url)       // adds NetworkError
    const ok       = yield* ensureOk(response)  // adds HttpError
    const json     = yield* parseJson(ok)       // adds JsonParseError
    return json as User
  })
// Return type: Effect<User, NetworkError | HttpError | JsonParseError, never>
```

**Every `yield*` can fail - Effect unions all error types automatically!**

### Exhaustive Handling with `switch`

```typescript
Effect.match({
  onSuccess: (user) => `Found: ${user.name}`,
  onFailure: (error) => {
    switch (error._tag) {
      case "NetworkError":    return `Network: ${error.cause}`
      case "HttpError":       return `HTTP ${error.status}`
      case "JsonParseError":  return `Parse: ${error.raw}`
    }
    // TypeScript will error if you miss a case! ← exhaustive
  },
})
```

> **Demo:** `bun examples/03-typed-errors.ts`

---

## 4. Catching & Recovering from Errors (10 min)

### `catchAll` - Handle Everything

```typescript
program.pipe(
  Effect.catchAll((error) => Effect.succeed(fallback))
)
// Error type → never
```

### `catchTag` - Handle One Specific Error

```typescript
program.pipe(
  Effect.catchTag("NotFoundError", (e) =>
    Effect.succeed(defaultValue)
  )
)
// Removes NotFoundError from the error union, others remain
```

This is **surgical error recovery**. The type system tracks exactly which errors you've handled and which remain.

### `catchTags` - Handle Multiple by Name

```typescript
program.pipe(
  Effect.catchTags({
    NotFoundError: (e) => Effect.succeed("default"),
    ValidationError: (e) => Effect.succeed("invalid"),
    // DbError still in the error channel - NOT handled
  })
)
```

### `Effect.either` - Convert to Values

```typescript
const result = yield* Effect.either(program)
if (Either.isLeft(result)) {
  // result.left is the typed error
} else {
  // result.right is the success value
}
```

### Retry + Recovery

```typescript
program.pipe(
  Effect.retry({ times: 3 }),
  Effect.catchTag("DbError", () => Effect.succeed(fallback))
)
```

> **Demo:** `bun examples/04-catching-errors.ts`

---

## 5. Error Accumulation (8 min)

### The Default: Short-Circuit

Like `throw`, Effect stops at the first error:

```typescript
const name  = yield* validateName("")   // ← fails here
const email = yield* validateEmail("x") // never runs
```

### Collecting All Errors

**`Effect.all` with `{ mode: "validate" }`:**

```typescript
const result = Effect.all(
  {
    name: validateName(input.name),
    email: validateEmail(input.email),
    age: validateAge(input.age),
  },
  { mode: "validate" }  // ← the magic flag
)
// Runs ALL validations, collects ALL errors
```

**`Effect.validateAll` - Process a List:**

```typescript
Effect.validateAll([1, -3, 5, -7], (id) =>
  id > 0 ? Effect.succeed(id) : Effect.fail(`${id} is negative`)
)
// Collects: ["-3 is negative", "-7 is negative"]
```

**`Effect.partition` - Keep Both Sides:**

```typescript
const [failures, successes] = yield* Effect.partition(items, process)
// failures: what went wrong
// successes: what worked
```

### When to Use What

| Function | Use Case |
|---|---|
| Default (gen) | Business logic - fail fast |
| `all` + validate | Form validation - show all errors |
| `validateAll` | Batch processing - report all failures |
| `partition` | Data pipeline - keep good data, log bad |

> **Demo:** `bun examples/05-error-accumulation.ts`

---

## 6. Defects vs Expected Errors (6 min)

### Two Kinds of Failure

| | Expected Errors (Failures) | Unexpected Errors (Defects) |
|---|---|---|
| **What** | Business logic failures | Bugs |
| **Examples** | "User not found", "Invalid input" | Null pointer, divide by zero |
| **In type?** | ✅ Yes - `Error` parameter | ❌ No - not tracked |
| **Caught by `catchAll`?** | ✅ Yes | ❌ No |
| **Philosophy** | You planned for this | You did NOT plan for this |

### Why This Matters

If **every possible failure** were in the type, your error unions would be absurd:

```typescript
// Nobody wants this:
Effect<User, NetworkError | HttpError | OutOfMemoryError | StackOverflowError | ..., never>
```

Effect separates **expected failures** (your domain) from **defects** (bugs that should crash).

### Converting Between Them

```typescript
// "If this fails, it's a bug - crash"
Effect.orDie          // Error → Defect

// "Catch even bugs and make them typed"
Effect.catchAllDefect // Defect → Error

// "Catch absolutely everything"
Effect.catchAllCause  // Both errors and defects
```

> **Demo:** `bun examples/06-defects-vs-errors.ts`

---

## 7. Pipe & Composition (5 min)

### Two Equivalent Styles

**Generator style** (reads like imperative code):

```typescript
const program = Effect.gen(function* () {
  const a = yield* getA()
  const b = yield* getB(a)
  return b + 1
})
```

**Pipe style** (reads like a data pipeline):

```typescript
const program = getA().pipe(
  Effect.flatMap((a) => getB(a)),
  Effect.map((b) => b + 1)
)
```

### Key Operators

| Operator | Does | Like |
|---|---|---|
| `map` | Transform success value | `Array.map` |
| `flatMap` | Chain to another Effect | `Promise.then` |
| `tap` | Side effect, keep value | Logging/debugging |
| `all` | Combine independent effects | `Promise.all` |

### When to Use Which

- **Generators**: Complex logic, branching, loops
- **Pipes**: Simple data transformations, operator chains

> **Demo:** `bun examples/07-pipe-and-composition.ts`

---

## 8. Services & Layers (3 min)

### Type-Safe Dependency Injection

**Define a service:**

```typescript
class BeerRepo extends Context.Tag("BeerRepo")<
  BeerRepo,
  { readonly getAll: Effect<Beer[]> }
>() {}
```

**Use it (adds to Requirements):**

```typescript
const program = Effect.gen(function* () {
  const repo = yield* BeerRepo
  return yield* repo.getAll
})
// Effect<Beer[], never, BeerRepo>  ← Requirements!
```

**Provide it:**

```typescript
const BeerRepoLive = Layer.succeed(BeerRepo, { getAll: Effect.succeed([...]) })
program.pipe(Effect.provide(BeerRepoLive))
// Effect<Beer[], never, never>  ← satisfied!
```

**The compiler refuses to run until all Requirements are provided.**

Swap implementations for testing - same business logic, different infra.

> **Demo:** `bun examples/08-services-and-layers.ts`

---

## 9. Real-World Example (2 min)

A beer ordering system with:
- 4 error types: `BeerNotFoundError`, `OutOfStockError`, `InvalidOrderError`, `PaymentError`
- 3 services: `BeerCatalog`, `PaymentService`, `NotificationService`
- Full type-safe error recovery with `catchTags`
- Multiple scenarios demonstrating each failure mode

> **Demo:** `bun examples/09-real-world-example.ts`

---

## Recap - What Effect Gives You

| Problem | TypeScript | Effect |
|---|---|---|
| **What errors can this throw?** | Read the code | Read the type |
| **Did I handle all errors?** | Hope so | Compiler checks |
| **Which errors are left?** | No idea | Type shows remaining |
| **Test with different deps?** | Mock everything | Swap a Layer |
| **Collect multiple errors?** | Manual accumulation | `validate` mode |
| **Expected vs unexpected?** | All thrown equally | Failures vs Defects |

## Resources

- **Docs:** https://effect.website/docs
- **GitHub:** https://github.com/Effect-TS/effect
- **Discord:** https://discord.gg/effect-ts
- **These examples:** `bun examples/01-why-effect.ts` through `09-real-world-example.ts`

---

*Built for Beer.js with Effect v3*
