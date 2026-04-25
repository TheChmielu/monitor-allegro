# Allegro Monitor — Dokumentacja techniczna

> Wewnętrzne narzędzie analityczne do zarządzania sprzedażą na Allegro. Łączy dane z trzech zewnętrznych systemów w jednym dashboardzie, oblicza marże, wykrywa problemy i analizuje efektywność reklam.

---

## Stos technologiczny

| Warstwa | Technologia |
|---------|-------------|
| Framework | Next.js 14 (App Router) |
| Język | TypeScript |
| UI | React 18, Tailwind CSS |
| Wykresy | Recharts |
| ORM | Prisma 5 |
| Baza danych | PostgreSQL (prod) / SQLite (dev) |
| State management | Zustand |
| Ikony | Lucide React |
| Import XLSX | SheetJS (xlsx) |
| Daty | date-fns |

---

## Integracje zewnętrzne

### 1. Allegro API (OAuth 2.0)
Seller account z tokenem użytkownika. Auto-refresh tokenu 5 minut przed wygaśnięciem.

Synchronizowane dane:
- Oferty (ceny, stany, kategorie, wizyty, obserwujący)
- Zamówienia i pozycje zamówień (wielowalutowe)
- Wpisy billingowe — opłaty i zwroty (30+ typów: prowizje, dostawa, reklamy, promocje)

### 2. Fakturownia
Synchronizacja cen zakupu netto + stawek VAT. Dopasowanie produktów po EAN (priorytet) lub SKU (fallback). Aktualizuje pole `purchasePrice` w bazie.

### 3. Raporty reklam (import XLSX)
Raporty wydajności reklam Allegro Ads. Upload pliku → automatyczne parsowanie → fuzzy-match po nazwie oferty. Obsługuje kilka formatów eksportu (Allegro Ads native + zewnętrzne narzędzia raportujące). Wyciąga zakres dat z nazwy pliku (format polski DD.MM.YYYY oraz ISO YYYY-MM-DD).

---

## Baza danych — model danych

```
Offer ─────────┬─ OrderItem ──── Order
               ├─ BillingEntry
               ├─ MarginSnapshot
               ├─ AdReport
               └─ Problem

AllegroToken
SyncLog
AdReportUpload
```

### Kluczowe modele

**Offer** — oferta Allegro
`id, name, price, stock, status, purchasePrice, taxRate, deliveryPrice, categoryId, visits, watchers, ean`

**Order + OrderItem** — zamówienia klientów
`totalAmount` (z dostawą), `currency`, `paidAt`, `status` + per-pozycja: `unitPrice`, `quantity`

**BillingEntry** — każda opłata/zwrot Allegro
`type` (kod: SUC, HB4, NSP, ...), `amount` (ujemny = opłata), `currency`, `occurredAt`
Powiązany z ofertą LUB zamówieniem (dla opłat na poziomie zamówienia)

**MarginSnapshot** — prewyliczona marża miesięczna per oferta
`revenue, fees, purchaseCost, margin, marginPct` → używany do szybkich agregacji w dashboardzie

**AdReport** — dane reklamowe per oferta per dzień (z importu XLSX)
`clicks, impressions, cost, sales, roas, acos, reportDate`
Unique constraint: `(offerName, reportDate)` — zapobiega duplikatom

**Problem** — wykryte problemy (OPEN / RESOLVED / DISMISSED)
`type, severity (HIGH/MEDIUM/LOW), title, description, value`

---

## Workflow danych

```
ZEWNĘTRZNE ŹRÓDŁA
  ├─ Allegro API    → POST /api/allegro/sync
  ├─ Fakturownia    → POST /api/fakturownia/sync
  └─ Raport reklam XLSX → POST /api/ad-reports/upload

           ↓

BAZA DANYCH
  Offer, Order, OrderItem, BillingEntry, AdReport

           ↓

WARSTWA OBLICZENIOWA
  calculateMarginForOffer()
    ├─ przychód z zamówień (z proporcjonalnym podziałem dostawy)
    ├─ opłaty Allegro (bezpośrednie + podział opłat zamówieniowych)
    └─ koszt zakupu brutto (cena netto × VAT × ilość)

  detectProblems()
    └─ skanuje MarginSnapshots → tworzy Problem records

           ↓

API ENDPOINTS → FRONTEND
```

---

## Obliczanie marży — kluczowa logika

### Przychód
```
przychód = suma totalAmount zamówień (ze statusem != CANCELLED)
         = cena sprzedaży + dostawa zapłacona przez klienta
```

Dla zamówień wielopozycyjnych: przychód oferty = `totalAmount × (wartość_tej_oferty / wartość_wszystkich_ofert_w_zamówieniu)`

### Koszty opłat
- **Bezpośrednie** (SUC, itp.) — powiązane wprost z ofertą
- **Zamówieniowe** (HB4, DXP, ...) — koszt dostawy dzielony proporcjonalnie między oferty w zamówieniu (z pominięciem ofert SMART)
- **Reklamy** (NSP) — z danych AdReport (import XLSX)

### Marża
```
margin PLN  = przychód − koszt_zakupu_brutto − opłaty
margin %    = margin PLN / przychód × 100
BE ACOS     = margin % (próg rentowności reklam)
```

### Marża netto (widok księgowy)
```
przychód_netto = przychód / (1 + VAT/100)
margin_netto % = margin PLN / przychód_netto × 100
```

---

## Moduły aplikacji

### Dashboard (`/monitor/dashboard`)
Przegląd KPI za wybrany okres z porównaniem do poprzedniego okresu.

**Metryki:**
- Liczba aktywnych ofert i zamówień
- Przychód brutto (z dostawą)
- Prowizje Allegro (SUC) — suma i % przychodu
- Koszty dostawy (HB4, DXP i inne)
- Koszty reklam (NSP)
- Koszty promocji (FSF, SB1, RET)
- Marża brutto i netto PLN oraz %
- Wykres trendów dzienny (AreaChart)
- Alerty problemów (HIGH / MEDIUM / LOW)

**Filtry okresu:** 7d, 14d, 30d, bieżący miesiąc, zakres własny

---

### Oferty (`/monitor/offers`)
Tabela wszystkich ofert posortowana domyślnie po marży malejąco.

**Kolumny:** Nazwa, Marża %, Marża PLN, Przychód, Cena, Stan magazynowy, Status, Wizyty
**Filtry:** Wyszukiwanie tekstowe, status (ACTIVE/INACTIVE/ENDED)
**Kolorowanie:** zielony (>10%), pomarańczowy (5–10%), czerwony (<5% lub ujemna)

---

### Szczegół oferty (`/monitor/offers/[offerId]`)
Pełny breakdown rentowności dla jednej oferty za wybrany okres.

**Sekcje:**
- Dane oferty (cena, stan, wizyty, EAN, kategoria)
- Przychody — per zamówienie z podziałem wielowalutowym
- Opłaty — breakdown po typach (prowizje / dostawa / reklamy / promo)
- Koszt zakupu
- Podsumowanie marży (brutto i netto)
- Sugestie optymalizacji kategorii (alternatywne kategorie z niższą prowizją)

---

### Billing (`/monitor/billing`)
Chronologiczny log wszystkich transakcji Allegro — opłaty i zwroty z datą, typem i kwotą.

---

### Reklamy (`/monitor/ads`)
Analiza efektywności kampanii Allegro Ads na podstawie importowanych raportów reklamowych.

**Metryki per oferta:**
| Metryka | Opis |
|---------|------|
| Wydatki | Łączny koszt reklam w okresie |
| Przychód z reklam | Wartość sprzedaży przypisanej reklamom |
| ROAS | Return on Ad Spend = przychód / wydatki |
| ACOS | Advertising Cost of Sale = wydatki / przychód × 100% |
| CTR | Click-Through Rate = kliknięcia / wyświetlenia |
| Marża % | Z MarginSnapshot |
| Headroom | Marża % − ACOS → przestrzeń do skalowania |

**Kategoryzacja automatyczna:**
- 🔴 **Burning Budget** — wysoki ACOS, niska marża (reklamy generują straty)
- 🟢 **Push Harder** — dobry ROAS, pozytywny headroom (potencjał do skalowania)

**Wykres rozrzutu:** ACOS (oś X) vs Marża % (oś Y) — wizualnie pokazuje rentowność per oferta

**Upload raportu:** XLSX → automatyczne parsowanie → dopasowanie ofert → deduplicacja → zapis

---

### Ustawienia (`/monitor/settings`)
- Status połączenia z Allegro (OAuth)
- Rozłącz / Połącz ponownie
- Synchronizacja cen zakupu z Fakturownia
- Historia synchronizacji (typ, status, liczba rekordów, czas)

---

## Typy opłat Allegro (obsługiwane kody)

| Kod | Typ |
|-----|-----|
| SUC | Prowizja od sprzedaży |
| HB4, DXP, DPB, HLB | Dostawa (różne metody) |
| NSP | Reklamy Allegro Ads |
| FSF | Allegro Smart! opłata |
| SB1, RET | Promowanie ofert |
| MPS, MPK | Płatności Allegro Pay |
| ... | 30+ typów łącznie |

---

## Wykrywanie problemów

System automatycznie wykrywa i klasyfikuje problemy na podstawie MarginSnapshot:

| Typ | Severity | Warunek |
|-----|----------|---------|
| NEGATIVE_MARGIN | HIGH | Marża < 0% |
| LOW_MARGIN | HIGH/MEDIUM | Marża < 5% / < 10% |
| HIGH_FEES | MEDIUM | Opłaty > 20% przychodu |
| HIGH_ADS_COST | MEDIUM | Koszt reklam > potencjalna marża |
| NO_SALES | LOW | Brak zamówień w okresie |
| LOW_STOCK | LOW | Stan < 5 szt. |
| NO_PURCHASE_PRICE | LOW | Brak ceny zakupu w systemie |

Statusy: **OPEN → RESOLVED / DISMISSED**

---

## Obsługa wielu walut

Zamówienia mogą być w PLN, CZK, HUF, EUR. Wszystkie agregacje przeliczane do PLN.

| Waluta | Kurs |
|--------|------|
| CZK | ×0.17 |
| HUF | ×0.011 |
| EUR | ×4.30 |
| PLN | ×1.00 |

---

## Bezpieczeństwo

- Autentykacja dashboardu: hasło → HTTP-only cookie (24h), enforced przez Next.js middleware na `/monitor/*`
- Allegro OAuth: token w bazie danych, auto-refresh przed wygaśnięciem
- Nagłówki HTTP: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `X-Robots-Tag: noindex`
- CRON endpoints chronione `CRON_SECRET`

---

## Zmienne środowiskowe

```env
DATABASE_URL              # PostgreSQL (prod) lub SQLite (dev)
DASHBOARD_PASSWORD        # Hasło do logowania
ALLEGRO_CLIENT_ID         # OAuth app credentials
ALLEGRO_CLIENT_SECRET
ALLEGRO_REDIRECT_URI
FAKTUROWNIA_API_TOKEN     # Token API Fakturownia
FAKTUROWNIA_DOMAIN        # Subdomena konta
CRON_SECRET               # Ochrona endpointów cron
```

---

## Komendy

```bash
npm run dev        # Serwer deweloperski (http://localhost:3000)
npm run build      # prisma generate + migrate deploy + next build
npm run lint       # ESLint
npx prisma studio  # Przeglądarka bazy danych
```

---

*Narzędzie zbudowane na zamówienie dla potrzeb zarządzania sprzedażą Allegro.*
