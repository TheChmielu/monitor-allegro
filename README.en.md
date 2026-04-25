# Allegro Monitor

> Internal analytics dashboard for Allegro sellers. Pulls data from Allegro API, an accounting & inventory system (Fakturownia) and Allegro Ads into a single dashboard. Calculates real per-offer margins, detects issues and analyzes ad profitability.

![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-14-000000?logo=next.js)
![Prisma](https://img.shields.io/badge/Prisma-5-2D3748?logo=prisma)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-prod-336791?logo=postgresql&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)

🇵🇱 [Wersja polska](README.md)

---

![Dashboard](docs/screenshots/dashboard.png)

## The problem

A typical Allegro seller juggles five sources of truth: order exports, fee reports, purchase price spreadsheets, ad performance reports and a homemade margin formula in Excel. Result: hours of manual work per week, computational errors and no clear answer to a simple question — **"Which listing is actually making money?"**.

## The solution

A single dashboard that automatically syncs data from three sources, computes net and gross margins across 30+ Allegro fee types, automatically flags issues (negative margin, high fees, dead listings) and analyzes Ads ROI.

---

## Who it's for

Allegro sellers running their own inventory who want to manage margin at the per-listing level rather than "overall revenue". Especially those running Allegro Ads who want to know whether advertising is actually profitable.

## What it delivers in practice

- **Surfaces a few unprofitable listings every week** — invisible in Allegro's own reports because those don't account for purchase cost. Response: price correction, pausing ad-agency promotion or replacing the product.
- **Pinpoints budget-burning Ads campaigns** — comparing per-listing ACOS against margin shows directly where advertising eats profit.
- **Replaces 5 separate data sources** (order exports, fee reports, purchase prices from the accounting system, ad reports, Excel margin calculations) with a single dashboard.
- **Handles multi-currency international sales** — revenue and costs in PLN/CZK/HUF/EUR are normalized into a single margin currency.

---

## Stack

| Layer | Tech |
|-------|------|
| Framework | Next.js 14 (App Router) |
| Language | TypeScript |
| UI | React 18 + Tailwind CSS |
| ORM | Prisma 5 |
| Database | PostgreSQL (prod) / SQLite (dev) |
| Charts | Recharts |
| State | Zustand |
| Data import | SheetJS (xlsx) |

## Features

- **KPI dashboard** — revenue, fees, delivery and ad costs, gross and net margin, daily trends, period-over-period comparisons
- **Listings table** — sort by margin, threshold-based color coding, status and text filters
- **Listing detail view** — full profitability breakdown by fee type, suggested alternative categories with lower commission
- **Issue detection** — automatic classification (NEGATIVE_MARGIN, LOW_MARGIN, HIGH_FEES, HIGH_ADS_COST, NO_SALES, LOW_STOCK, NO_PURCHASE_PRICE) with severity levels
- **Allegro Ads analysis** — ROAS, ACOS, CTR, headroom; auto-categorization "Burning Budget" vs "Push Harder"; ACOS × margin scatter plot
- **Multi-currency** — orders in PLN/CZK/HUF/EUR converted to PLN
- **Allegro OAuth** — token auto-refresh 5 min before expiry, connection status surfaced in settings
- **Ad report XLSX import** — fuzzy match by listing name, deduplication, date range extracted from filename

## Architecture

```
EXTERNAL SOURCES              DATABASE                  COMPUTE LAYER
  Allegro API     ──┐         Offer                      calculateMarginForOffer()
  Fakturownia     ──┼──────►  Order, OrderItem    ────►  detectProblems()
  Ad report XLSX  ──┘         BillingEntry               buildAdReport()
                              MarginSnapshot
                              AdReport, Problem                   │
                                                                  ▼
                                                          API + Frontend
```

Per-offer margin computed as `revenue − gross purchase cost − total fees`, where:
- revenue includes a proportional split of customer-paid delivery across line items in an order,
- order-level fees (e.g. Allegro shipping) are split between offers proportionally to their value, excluding SMART listings,
- monthly margin snapshots (`MarginSnapshot`) are precomputed for fast dashboard aggregations.

## Security

- Authentication: password → HTTP-only cookie (24h), enforced by Next.js middleware on `/monitor/*`
- Allegro OAuth token persisted in DB with auto-refresh
- Headers: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `X-Robots-Tag: noindex`
- Cron endpoints protected by `CRON_SECRET`

## Author

**Orbisnet Tomasz Chmielewski**

## License

[MIT](LICENSE) © 2026 Orbisnet Tomasz Chmielewski
