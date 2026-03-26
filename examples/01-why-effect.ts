/**
 * Example 01: Why Effect?
 *
 * Let's look at a common pattern in TypeScript and see what's wrong with it.
 * Then we'll see how Effect solves these problems.
 *
 * Run: bun examples/01-why-effect.ts
 */

// ============================================================
// THE PROBLEM: Traditional TypeScript error handling
// ============================================================

// Imagine a simple "fetch user" function. What can go wrong?

async function fetchUserTraditional(id: number): Promise<{ name: string }> {
  const res = await fetch(`https://jsonplaceholder.typicode.com/users/${id}`)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

// The function signature says: Promise<{ name: string }>
// But it LIES. It can throw:
//   - NetworkError (no internet)
//   - HTTP errors (404, 500)
//   - JSON parse errors
//   - TypeError if the shape is wrong
//
// None of this is in the type signature. The caller has NO IDEA
// what can go wrong without reading the implementation.

// The typical "fix" is try/catch:
async function main() {
  try {
    const user = await fetchUserTraditional(1)
    console.log(user.name)
  } catch (e) {
    // What is `e`? It's `unknown`. Good luck.
    console.error("Something went wrong:", e)
  }
}

main()

// ============================================================
// KEY TAKEAWAYS FOR THE AUDIENCE:
// ============================================================
// 1. TypeScript's type system doesn't track errors
// 2. `throw` is invisible in function signatures
// 3. `catch(e)` gives you `unknown` - no help from the compiler
// 4. You must read implementations to know what can fail
// 5. There's no way to FORCE callers to handle specific errors
//
// Effect fixes ALL of this. Let's see how in the next example.
