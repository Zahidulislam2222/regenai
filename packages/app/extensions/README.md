# Shopify Functions

Three deployable Rust Functions are compiled to WebAssembly for Shopify's cart and checkout runtime. Shared helpers live in [`../extensions-shared`](../extensions-shared). The discount stacking rule implementation is retained in [`../experimental/discount-stacking`](../experimental/discount-stacking/README.md) because the current validation schema does not expose applied codes.

| Function | Target | Behaviour | Unit tests |
|---|---|---|---:|
| [`cart-contraindication`](cart-contraindication/) | `cart.validations.generate.run` | Adds a cart validation when a product's contraindication tag conflicts with a signed-in customer's health flag; guests and unflagged customers pass | 9 |
| [`b2b-tiered-pricing`](b2b-tiered-pricing/) | `cart.transform.run` | Generates line updates for company-tier and volume pricing; Shopify restricts line updates to Plus stores | 12 |
| [`delivery-customization`](delivery-customization/) | `cart.delivery-options.transform.run` | Hides express/same-day options for carts containing items flagged as FDA Class II devices; adds "Signature required" to options when any line requires signature delivery | 9 |

**Verified 2026-12-22 in Shopify's checkout on a test store:** `cart-contraindication` blocked a labelled product for a labelled customer, and `delivery-customization` hid Express for a labelled product. No order was placed. `b2b-tiered-pricing` is built and tested but not switched on, because it needs a Plus store. All three pass their unit tests and stay well under Shopify's size limit (39 to 68 KiB of 256 KiB).

## Build

```bash
cd packages/app
cargo test --workspace
cargo build --release --target wasm32-unknown-unknown -p <crate-name>
```

Release profile optimises for size (`opt-level = "z"`, LTO, stripped, `panic = "abort"`).

## Shopify limits that apply

Shopify's [Rust Function guide](https://shopify.dev/docs/apps/build/functions/programming-languages/rust-for-functions) requires `wasm32-unknown-unknown` and names a 256 kB module limit. [Cart Transform](https://shopify.dev/docs/api/functions/2026-01/cart-transform) restricts `lineUpdate` operations to Plus stores. Custom apps containing Functions are available on Plus live stores; a public App Store distribution is the documented all-plan path.

## Release boundary

A passing build does not prove that a rule works in a store. Check the API version and the store's plan, then test each rule in a real checkout before switching it on.

## Before release

- Review the app's permissions; the current configuration asks for `read_products` only.
- Repeat the checkout test on the client's own test store.
- `cart-contraindication` relies on customer health-related metafields — requires the privacy review in [PRIVACY.md](../../../docs/PRIVACY.md) before use with real customers
