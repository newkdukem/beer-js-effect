/**
 * Example 09: Real-World Example — Beer API with Full Error Handling
 *
 * Let's put it all together: typed errors, services, layers,
 * error recovery, and composition in a realistic scenario.
 *
 * Run: bun examples/09-real-world-example.ts
 */

import { Context, Data, Effect, Layer } from "effect"

// ============================================================
// Domain types
// ============================================================

interface Beer {
  id: number
  name: string
  style: string
  abv: number
  brewery: string
}

interface BeerOrder {
  beerId: number
  quantity: number
  customerName: string
}

// ============================================================
// Error types — every failure mode is explicit
// ============================================================

class BeerNotFoundError extends Data.TaggedError("BeerNotFoundError")<{
  readonly beerId: number
}> {}

class OutOfStockError extends Data.TaggedError("OutOfStockError")<{
  readonly beer: string
  readonly requested: number
  readonly available: number
}> {}

class InvalidOrderError extends Data.TaggedError("InvalidOrderError")<{
  readonly reason: string
}> {}

class PaymentError extends Data.TaggedError("PaymentError")<{
  readonly amount: number
  readonly reason: string
}> {}

// ============================================================
// Service interfaces
// ============================================================

class BeerCatalog extends Context.Tag("BeerCatalog")<
  BeerCatalog,
  {
    readonly findById: (id: number) => Effect.Effect<Beer, BeerNotFoundError>
    readonly checkStock: (id: number, qty: number) => Effect.Effect<number, OutOfStockError | BeerNotFoundError>
  }
>() {}

class PaymentService extends Context.Tag("PaymentService")<
  PaymentService,
  {
    readonly charge: (amount: number, customer: string) => Effect.Effect<string, PaymentError>
  }
>() {}

class NotificationService extends Context.Tag("NotificationService")<
  NotificationService,
  {
    readonly notify: (customer: string, message: string) => Effect.Effect<void>
  }
>() {}

// ============================================================
// Business logic — pure, testable, fully typed errors
// ============================================================

const validateOrder = (order: BeerOrder) =>
  Effect.gen(function* () {
    if (order.quantity <= 0) {
      return yield* Effect.fail(
        new InvalidOrderError({ reason: "Quantity must be positive" })
      )
    }
    if (order.quantity > 10) {
      return yield* Effect.fail(
        new InvalidOrderError({ reason: "Max 10 per order" })
      )
    }
    if (!order.customerName.trim()) {
      return yield* Effect.fail(
        new InvalidOrderError({ reason: "Customer name required" })
      )
    }
    return order
  })

const processOrder = (order: BeerOrder) =>
  Effect.gen(function* () {
    const catalog = yield* BeerCatalog
    const payment = yield* PaymentService
    const notifications = yield* NotificationService

    // Step 1: Validate
    const validOrder = yield* validateOrder(order)

    // Step 2: Find beer
    const beer = yield* catalog.findById(validOrder.beerId)

    // Step 3: Check stock
    const available = yield* catalog.checkStock(beer.id, validOrder.quantity)

    // Step 4: Charge
    const pricePerPint = beer.abv * 1.5 // more ABV = more expensive 🍺
    const total = pricePerPint * validOrder.quantity
    const receiptId = yield* payment.charge(total, validOrder.customerName)

    // Step 5: Notify
    yield* notifications.notify(
      validOrder.customerName,
      `Order confirmed! ${validOrder.quantity}x ${beer.name} — Receipt: ${receiptId}`
    )

    return {
      receiptId,
      beer: beer.name,
      quantity: validOrder.quantity,
      total: total.toFixed(2),
      remaining: available - validOrder.quantity,
    }
  })

// Hover over processOrder's type:
// Effect<OrderResult,
//   InvalidOrderError | BeerNotFoundError | OutOfStockError | PaymentError,
//   BeerCatalog | PaymentService | NotificationService>
//
// EVERY error and dependency is visible!

// ============================================================
// Implementations
// ============================================================

const inventory: Record<number, { beer: Beer; stock: number }> = {
  1: { beer: { id: 1, name: "Hazy IPA", style: "IPA", abv: 6.5, brewery: "Local Brew Co" }, stock: 20 },
  2: { beer: { id: 2, name: "Pilsner", style: "Lager", abv: 4.5, brewery: "Czech House" }, stock: 0 },
  3: { beer: { id: 3, name: "Imperial Stout", style: "Stout", abv: 10.2, brewery: "Dark Arts" }, stock: 10 },
}

const BeerCatalogLive = Layer.succeed(BeerCatalog, {
  findById: (id) => {
    const entry = inventory[id]
    return entry
      ? Effect.succeed(entry.beer)
      : Effect.fail(new BeerNotFoundError({ beerId: id }))
  },
  checkStock: (id, qty) =>
    Effect.gen(function* () {
      const entry = inventory[id]
      if (!entry) return yield* Effect.fail(new BeerNotFoundError({ beerId: id }))
      if (entry.stock < qty) {
        return yield* Effect.fail(
          new OutOfStockError({
            beer: entry.beer.name,
            requested: qty,
            available: entry.stock,
          })
        )
      }
      return entry.stock
    }),
})

const PaymentServiceLive = Layer.succeed(PaymentService, {
  charge: (amount, customer) =>
    amount > 100
      ? Effect.fail(new PaymentError({ amount, reason: "Exceeds daily limit" }))
      : Effect.succeed(`RCP-${Date.now()}-${customer.slice(0, 3).toUpperCase()}`),
})

const NotificationServiceLive = Layer.succeed(NotificationService, {
  notify: (customer, message) =>
    Effect.sync(() => console.log(`  📬 [${customer}]: ${message}`)),
})

const AppLive = Layer.merge(
  BeerCatalogLive,
  Layer.merge(PaymentServiceLive, NotificationServiceLive)
)

// ============================================================
// Running various scenarios
// ============================================================

const runOrder = (label: string, order: BeerOrder) =>
  Effect.gen(function* () {
    console.log(`\n=== ${label} ===`)
    const result = yield* processOrder(order).pipe(
      Effect.catchTags({
        InvalidOrderError: (e) =>
          Effect.succeed({ error: `Invalid: ${e.reason}` }),
        BeerNotFoundError: (e) =>
          Effect.succeed({ error: `Beer #${e.beerId} not found` }),
        OutOfStockError: (e) =>
          Effect.succeed({
            error: `${e.beer}: only ${e.available} left, wanted ${e.requested}`,
          }),
        PaymentError: (e) =>
          Effect.succeed({ error: `Payment failed ($${e.amount}): ${e.reason}` }),
      })
    )
    console.log("  Result:", JSON.stringify(result, null, 4))
  })

const scenarios = Effect.gen(function* () {
  // Happy path
  yield* runOrder("Happy path: 3 Hazy IPAs", {
    beerId: 1,
    quantity: 3,
    customerName: "Alice",
  })

  // Beer not found
  yield* runOrder("Unknown beer", {
    beerId: 99,
    quantity: 1,
    customerName: "Bob",
  })

  // Out of stock
  yield* runOrder("Out of stock Pilsner", {
    beerId: 2,
    quantity: 1,
    customerName: "Charlie",
  })

  // Invalid order
  yield* runOrder("Invalid quantity", {
    beerId: 1,
    quantity: -1,
    customerName: "Dave",
  })

  // Payment too high
  yield* runOrder("Over payment limit", {
    beerId: 3,
    quantity: 8,
    customerName: "Eve",
  })
})

await Effect.runPromise(scenarios.pipe(Effect.provide(AppLive)))

// ============================================================
// KEY TAKEAWAYS:
// ============================================================
// 1. Real apps have many error types — Effect makes them ALL visible
// 2. catchTags provides exhaustive, type-safe error handling
// 3. Services decouple business logic from infrastructure
// 4. The type signature IS the documentation
// 5. You can test with different Layer implementations
// 6. Error handling composes naturally through the pipeline
