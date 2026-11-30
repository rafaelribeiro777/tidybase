# Supplies

Cleaning-supply price comparison, a shared shopping list and supply expenses. Owners and Managers (admins)
keep a catalog of products with the prices they checked themselves, compare unit prices, add items to the
shopping list, and record purchases as expenses that lower the estimated profit on `/dashboard`. Screens:
`/supplies`, `/supplies/new`, `/supplies/[id]/edit`; the integration status also appears on
`/settings?tab=data`. Supervisors, Employees and customers never see this feature.

## Files

| File | Kind | What it does |
|---|---|---|
| `supplies.ts` | pure logic (safe on client and server) | Option lists and price math: `RETAILERS`, `RETAILER_NAMES`, `retailerSearchLinks(q)`, `SUPPLY_CATEGORIES`, `UNITS`, `BASE_UNIT`, `unitPrice(priceCents, packageSize, unit)`, `totalPrice(priceCents, shippingCents)`, the `LiveProvider` interface, `LIVE_PROVIDERS` (intentionally empty) and `liveProvidersConfigured()`. Imported by client components in `src/app/(app)/supplies`. |
| `supply-actions.ts` | server actions ("use server") | Catalog: `saveProduct`, `deleteProduct`, `toggleFavorite`. Shopping list: `addToList`, `updateListItem`, `togglePurchased`, `removeListItem`, `clearPurchased`. Expenses: `addExpense`, `deleteExpense`. |

## Screens (routes)

- `/supplies` — `src/app/(app)/supplies` (`page.tsx`, `supply-table.tsx`, `shopping-list.tsx`) — Owner/Manager — product table filtered by search/category/retailer/favorites and sorted by unit price, total or name; "best value" badge (lowest unit price per category and unit family, only when there are at least two); stale-price warning when `verifiedAt` is over 30 days old; retailer search links; shopping list; this month's expenses (last 10).
- `/supplies/new` and `/supplies/[id]/edit` — `src/app/(app)/supplies/new`, `src/app/(app)/supplies/[id]/edit` (`../product-form.tsx`) — Owner/Manager — `ProductForm` posting to `saveProduct` / `deleteProduct`; warns (`supplies.editingDemo`) when editing a `DEMO` sample.
- `/settings?tab=data` — `src/app/(app)/settings` — Owner/Manager — "retailers" integration is shown as connected when `liveProvidersConfigured()` is not empty.

## Data

- `SupplyProduct` — `name`, `category` (one of `SUPPLY_CATEGORIES`), `brand`, `retailer` (`WALMART` | `AMAZON` | `HOME_DEPOT` | `LOWES` | `COSTCO` | `TARGET` | `OTHER`), `packageSize` (Float), `unit` (one of `UNITS`), `priceCents` / `shippingCents` (nullable cents), `availability` `IN_STOCK` | `OUT_OF_STOCK` | `UNKNOWN`, `url`, `imageUrl`, `verifiedAt` (`YYYY-MM-DD` the price was checked), `source` `MANUAL` | `DEMO` | a provider name, `favorite`.
- `ShoppingListItem` — `name`, `quantity` (Int), `purchased`, optional `productId` (set to null when the product is deleted, `onDelete: SetNull`).
- `Expense` — `date` (`YYYY-MM-DD`), `category` (schema allows `SUPPLIES` | `OTHER`; this code only writes `SUPPLIES`), `description`, `amountCents`. Read by `getFinancials` in `src/features/billing/finance.ts`.
- `DEMO` products are created by `prisma/seed.ts` for the demo company.

## Translations

Main dictionaries `src/messages/{en,es,pt}.json`: `supplies.*`, `nav.supplies`, plus `common.*` and `validation.*` (`validation.url`). Keys built dynamically (listed in `DYNAMIC` in `scripts/check-i18n.ts`): `supplies.categories.${c}`, `supplies.units.${u}`, `supplies.unitsPlural.${u}` (used for `count`, `rolls`, `sheets`, `pack`), `supplies.availability.${a}`, and `nav.supplies`. Retailer names come from `RETAILER_NAMES` and are not translated, except `OTHER` (`supplies.otherRetailer`).

## Rules to keep

- Every action calls `requireCtx()` (admins only) and scopes by `companyId`; updates and deletes use `updateMany`/`deleteMany` with `companyId`, or update by id only after a `companyId`-scoped `findFirst` (`toggleFavorite`, `togglePurchased`, the quantity bump in `addToList`), so foreign ids do nothing.
- Never invent retailer prices. A price is `MANUAL` (typed by an admin, with the date checked), `DEMO` (labelled sample data from the seed) or comes from an authorized integration in `LIVE_PROVIDERS`. `LIVE_PROVIDERS` is empty on purpose: no scraping. Without a provider the UI shows retailer search links (`OTHER` has none).
- `saveProduct` always sets `source: "MANUAL"`, so saving a `DEMO` sample turns it into a real entry. `verifiedAt` is stored only when a price is given (default `ctx.today`), otherwise null. `url` and `imageUrl` must be `http(s)` URLs.
- `addToList` with a `productId` increases the quantity of an existing unpurchased item for that product instead of adding a second row; free-text items have `productId` null and a name cut to 200 characters.
- `togglePurchased` creates an `Expense` (category `SUPPLIES`, date `ctx.today`, `priceCents × quantity + shippingCents` once) only when marking an item purchased and its product has a price. Un-marking does not delete that expense, and marking it purchased again creates another one. `clearPurchased` deletes purchased items but keeps their expenses.
- Expenses feed the dashboard profit, so `togglePurchased`, `addExpense` and `deleteExpense` revalidate `/dashboard` as well as `/supplies`.
- `unitPrice` returns fractional cents per base unit (`fl_oz`, `oz` or `count`; `rolls` and `sheets` keep their own unit) or null; the table formats it with `fmt.unitMoney`. Each unit's conversion factor lives in `UNIT_INFO`.
- Gotcha: the `/supplies` expense card loads only the 10 most recent `Expense` rows dated from the first of the current month (any category) and sums those, so with more than 10 expenses its total is lower than the dashboard figure from `getFinancials`.

## Connections

- Uses: `src/lib/db.ts`, `src/lib/context.ts` (`requireCtx`), `src/lib/validation.ts`, `src/lib/action-helpers.ts` (`withToast`).
- Used by: routes `/supplies*` and `/settings` (`liveProvidersConfigured`); `src/features/billing/finance.ts` reads the `Expense` rows written here.

## Common changes

- To add a supply category: add it to `SUPPLY_CATEGORIES` in `supplies.ts`, add `supplies.categories.<X>` to en/es/pt.json and to the `supplies.categories` line of `DYNAMIC` in `scripts/check-i18n.ts`; run `npx tsx scripts/check-i18n.ts`.
- To add a unit: add it to `UNITS` and to `UNIT_INFO` (family and factor to the base unit) in `supplies.ts`, add `supplies.units.<u>` (and `supplies.unitsPlural.<u>` if it is a count unit listed in `pkgUnit` in `src/app/(app)/supplies/supply-table.tsx`) in all three languages and to `DYNAMIC`.
- To add a retailer: add it to `RETAILERS` and `RETAILER_NAMES` (and a search URL to `SEARCH_URLS` if it has one) in `supplies.ts`; update the comment on `SupplyProduct.retailer` in `prisma/schema.prisma`.
- To connect a live price provider: implement `LiveProvider` and add it to `LIVE_PROVIDERS` once its API credentials are approved. Today nothing calls `search()`; the action or page that uses the results must be written too, storing the provider name in `source`.
