#!/bin/sh
set -e

# Baseline all existing migrations so that databases previously managed by
# "prisma db push" (no _prisma_migrations table) can be transitioned to
# "prisma migrate deploy" without the P3005 error.
# Safe to run on every deploy: if a migration is already tracked, the command
# exits non-zero and the "|| true" suppresses the error silently.
echo "Baselining existing migrations (safe no-op if already tracked)..."
npx prisma migrate resolve --applied 20260206100011_init || true
npx prisma migrate resolve --applied 20260206120329_add_purchase_price || true
npx prisma migrate resolve --applied 20260206130540_fakturownia_id_to_string || true
npx prisma migrate resolve --applied 20260206131736_add_tax_rate || true
npx prisma migrate resolve --applied 20260209091947_add_delivery_fields || true
npx prisma migrate resolve --applied 20260209122154_add_problem_tracking || true
npx prisma migrate resolve --applied 20260209143200_add_currency_fields || true
npx prisma migrate resolve --applied 20260209143318_add_billing_currency || true
npx prisma migrate resolve --applied 20260211174158_add_vinseo_upload || true
npx prisma migrate resolve --applied 20260302000000_add_category_path || true

echo "Applying pending migrations..."
npx prisma migrate deploy
echo "Starting server..."
exec npm start
