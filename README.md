# Allegro Monitor

> Wewnętrzny panel analityczny dla sprzedawców Allegro. Łączy dane z Allegro API, programem księgowo-magazynowym (Fakturownia) i Allegro Ads w jednym dashboardzie. Liczy realną marżę per oferta, wykrywa problemy i pokazuje rentowność reklam.

![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-14-000000?logo=next.js)
![Prisma](https://img.shields.io/badge/Prisma-5-2D3748?logo=prisma)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-prod-336791?logo=postgresql&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-green)

🇬🇧 [English version](README.en.md)

---

![Dashboard](docs/screenshots/dashboard.png)

## Problem

Sprzedawca Allegro typowo żongluje pięcioma źródłami danych: eksportem zamówień, raportem prowizji, arkuszem cen zakupu, raportem reklam i własnymi formułami w Excelu. Wynik: kilka godzin pracy tygodniowo, błędy w obliczeniach i brak odpowiedzi na proste pytanie — **"Która oferta naprawdę zarabia?"**.

## Rozwiązanie

Jeden panel, który automatycznie pobiera dane z trzech źródeł, liczy marżę netto i brutto z uwzględnieniem 30+ typów opłat Allegro, automatycznie wykrywa problemy (ujemna marża, wysokie prowizje, martwe oferty) i analizuje rentowność reklam Ads.

---

## Dla kogo

Sprzedawcy Allegro prowadzący własny magazyn, którzy chcą zarządzać marżą na poziomie pojedynczej oferty zamiast "ogólnego obrotu". Szczególnie ci, którzy korzystają z Allegro Ads i chcą wiedzieć, czy reklama faktycznie się opłaca.

## Co daje na co dzień

- **Co tydzień ujawnia kilka ofert z ujemną marżą** — niewidocznych w raportach Allegro, bo te nie uwzględniają kosztu zakupu. Reakcja: korekta ceny, wstrzymanie promocji w agencji reklamowej lub wymiana oferty.
- **Pokazuje, które kampanie Allegro Ads palą budżet** — porównanie ACOS z marżą per oferta wprost mówi, gdzie reklama zjada zysk.
- **Zastępuje 5 oddzielnych źródeł danych** (eksporty zamówień, raporty prowizji, ceny zakupu z systemu fakturowego, raporty Ads, kalkulacje w Excelu) jednym panelem.
- **Obsługuje wielowalutową sprzedaż zagraniczną** — przychody i koszty z PLN/CZK/HUF/EUR są przeliczane do jednej waluty marży.

---

## Stack

| Warstwa | Technologia |
|---------|-------------|
| Framework | Next.js 14 (App Router) |
| Język | TypeScript |
| UI | React 18 + Tailwind CSS |
| ORM | Prisma 5 |
| Baza | PostgreSQL (prod) / SQLite (dev) |
| Wykresy | Recharts |
| State | Zustand |
| Import danych | SheetJS (xlsx) |

## Funkcje

- **KPI Dashboard** — przychody, prowizje, koszty dostawy/reklam, marża brutto i netto, trendy dzienne, porównanie okresów
- **Tabela ofert** — sortowanie po marży, kolorowanie progowe, filtry statusu i tekstowe
- **Szczegół oferty** — pełny breakdown rentowności z podziałem na typy opłat, sugestie alternatywnych kategorii o niższej prowizji
- **Wykrywanie problemów** — automatyczna klasyfikacja (NEGATIVE_MARGIN, LOW_MARGIN, HIGH_FEES, HIGH_ADS_COST, NO_SALES, LOW_STOCK, NO_PURCHASE_PRICE) z poziomami severity
- **Analiza reklam Allegro Ads** — ROAS, ACOS, CTR, headroom; automatyczna kategoryzacja "Burning Budget" vs "Push Harder"; wykres rozrzutu ACOS × marża
- **Wielowalutowość** — zamówienia w PLN/CZK/HUF/EUR przeliczane do PLN
- **OAuth Allegro** — auto-refresh tokenu 5 min przed wygaśnięciem, status połączenia w panelu
- **Import raportów XLSX** — fuzzy-match po nazwie oferty, deduplikacja, wykrywanie zakresu dat z nazwy pliku

## Architektura

```
ZEWNĘTRZNE ŹRÓDŁA            BAZA DANYCH               WARSTWA OBLICZENIOWA
  Allegro API     ──┐         Offer                      calculateMarginForOffer()
  Fakturownia     ──┼──────►  Order, OrderItem    ────►  detectProblems()
  Raport Ads XLSX     ──┘         BillingEntry               buildAdReport()
                              MarginSnapshot
                              AdReport, Problem                   │
                                                                  ▼
                                                          API + Frontend
```

Marża per oferta liczona jako `przychód − koszt zakupu brutto − suma opłat`, gdzie:
- przychód obejmuje proporcjonalny podział wartości dostawy zapłaconej przez klienta między pozycje zamówienia,
- opłaty zamówieniowe (np. dostawa Allegro) dzielone między oferty proporcjonalnie do ich wartości, z pominięciem ofert SMART,
- snapshoty marży są wstępnie wyliczane miesięcznie (`MarginSnapshot`) dla wydajnych agregacji w dashboardzie.

## Bezpieczeństwo

- Autentykacja: hasło → HTTP-only cookie (24h), middleware Next.js egzekwuje na `/monitor/*`
- Token OAuth Allegro w bazie z auto-refreshem
- Nagłówki: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `X-Robots-Tag: noindex`
- Endpointy cronowe chronione `CRON_SECRET`

## Autor

**Orbisnet Tomasz Chmielewski**

## Licencja

[MIT](LICENSE) © 2026 Orbisnet Tomasz Chmielewski
