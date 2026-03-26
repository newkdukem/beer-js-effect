/**
 * Example 03: Typed Errors - The Star of the Show
 *
 * This is where Effect truly shines. Errors are PART OF THE TYPE.
 * The compiler knows exactly what can go wrong and forces you to deal with it.
 *
 * Run: bun examples/03-typed-errors.ts
 */

import { Data, Effect } from "effect";

// ============================================================
// Step 1: Define your error types with Data.TaggedError
// ============================================================

// TaggedError gives us:
// - A `_tag` discriminant field (for pattern matching)
// - Structural equality
// - Nice toString()

class NetworkError extends Data.TaggedError("NetworkError")<{
  readonly url: string;
  readonly cause: string;
}> {}

class HttpError extends Data.TaggedError("HttpError")<{
  readonly status: number;
  readonly url: string;
}> {}

class JsonParseError extends Data.TaggedError("JsonParseError")<{
  readonly raw: string;
}> {}

class UserNotFoundError extends Data.TaggedError("UserNotFoundError")<{
  readonly userId: number;
}> {}

// ============================================================
// Step 2: Write functions that return Effect with typed errors
// ============================================================

// Notice: EVERY possible failure is in the type signature!

const fetchUrl = (url: string): Effect.Effect<Response, NetworkError> =>
  Effect.tryPromise({
    try: () => fetch(url),
    catch: (e) => new NetworkError({ url, cause: String(e) }),
  });

const ensureOk = (
  response: Response,
  url: string,
): Effect.Effect<Response, HttpError> =>
  response.ok
    ? Effect.succeed(response)
    : Effect.fail(new HttpError({ status: response.status, url }));

const parseJson = (
  response: Response,
): Effect.Effect<unknown, JsonParseError> =>
  Effect.tryPromise({
    try: () => response.json(),
    catch: () => new JsonParseError({ raw: "Failed to parse response body" }),
  });

// ============================================================
// Step 3: Compose with generators - errors accumulate in the type!
// ============================================================

interface User {
  id: number;
  name: string;
  email: string;
}

const fetchUser = (id: number) =>
  Effect.gen(function* () {
    const url = `https://jsonplaceholder.typicode.com/users/${id}`;

    // Each yield* can fail - Effect tracks ALL of them
    const response = yield* fetchUrl(url);
    const okResponse = yield* ensureOk(response, url);
    const json = yield* parseJson(okResponse);

    const user = json as User;
    if (!user.name) {
      return yield* Effect.fail(new UserNotFoundError({ userId: id }));
    }

    return user;
  });

// Hover over fetchUser's return type:
// Effect<User, NetworkError | HttpError | JsonParseError | UserNotFoundError, never>
//
// 🔥 The type signature tells you EVERYTHING that can go wrong!
// Compare this to: Promise<User> - which tells you nothing.

// ============================================================
// Step 4: Run it and see it work
// ============================================================

console.log("--- Fetching a valid user ---");
const program = fetchUser(1).pipe(
  Effect.match({
    onSuccess: (user) => `✓ Found: ${user.name} (${user.email})`,
    onFailure: (error): string => {
      // `error` is typed as the FULL union - TypeScript knows!
      switch (error._tag) {
        case "NetworkError":
          return `✗ Network error hitting ${error.url}: ${error.cause}`;
        case "HttpError":
          return `✗ HTTP ${error.status} from ${error.url}`;
        case "JsonParseError":
          return `✗ Invalid JSON: ${error.raw}`;
        case "UserNotFoundError":
          return `✗ No user with id ${error.userId}`;
        default:
          return error;
      }
    },
  }),
);

const result = await Effect.runPromise(program);
console.log(result);

// Now try an invalid user
console.log("\n--- Fetching an invalid user ---");
const program2 = fetchUser(99999).pipe(
  Effect.match({
    onSuccess: (user) => `✓ Found: ${user.name}`,
    onFailure: (error) => `✗ Failed [${error._tag}]: ${JSON.stringify(error)}`,
  }),
);

const result2 = await Effect.runPromise(program2);
console.log(result2);

// ============================================================
// KEY TAKEAWAYS:
// ============================================================
// 1. Data.TaggedError creates error types with _tag discriminants
// 2. Effect functions declare their errors in the return type
// 3. When you compose effects, error types UNION automatically
// 4. The compiler forces exhaustive error handling via the switch
// 5. No more `catch(e: unknown)` - you know EXACTLY what failed
