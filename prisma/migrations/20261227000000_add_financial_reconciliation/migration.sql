-- Add payment method and reconciliation tracking to expenses, sales, and installments
ALTER TABLE "expenses" ADD COLUMN "payment_method" TEXT NOT NULL DEFAULT 'cash';
ALTER TABLE "expenses" ADD COLUMN "reference" TEXT;
ALTER TABLE "expenses" ADD COLUMN "reconciled_at" TIMESTAMP(3);

ALTER TABLE "sales" ADD COLUMN "bank_reference" TEXT;
ALTER TABLE "sales" ADD COLUMN "reconciled_at" TIMESTAMP(3);

ALTER TABLE "installments" ADD COLUMN "bank_reference" TEXT;
ALTER TABLE "installments" ADD COLUMN "reconciled_at" TIMESTAMP(3);

-- Daily Cashbook & End-of-Day Reconciliation Records
CREATE TABLE "daily_reconciliations" (
    "id" TEXT NOT NULL,
    "shop_id" TEXT NOT NULL,
    "reconciliation_date" TEXT NOT NULL,
    "opening_float" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "sales_total" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "cash_received" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "bank_received" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "card_received" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "cash_expenses" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "bank_expenses" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "expected_cash" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "counted_cash" DECIMAL(12,2),
    "cash_variance" DECIMAL(12,2),
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "closed_by_id" TEXT,
    "closed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "daily_reconciliations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "daily_reconciliations_shop_id_reconciliation_date_key" ON "daily_reconciliations"("shop_id", "reconciliation_date");
CREATE INDEX "daily_reconciliations_shop_id_reconciliation_date_idx" ON "daily_reconciliations"("shop_id", "reconciliation_date");

ALTER TABLE "daily_reconciliations" ADD CONSTRAINT "daily_reconciliations_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "daily_reconciliations" ADD CONSTRAINT "daily_reconciliations_closed_by_id_fkey" FOREIGN KEY ("closed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Bank Statement Uploads & Lines for Automated Reconciliation
CREATE TABLE "bank_statement_uploads" (
    "id" TEXT NOT NULL,
    "shop_id" TEXT NOT NULL,
    "bank_name" TEXT,
    "account_number" TEXT,
    "file_name" TEXT NOT NULL,
    "period_start" TIMESTAMP(3),
    "period_end" TIMESTAMP(3),
    "total_credits" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_debits" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "matched_count" INTEGER NOT NULL DEFAULT 0,
    "unmatched_count" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'in_progress',
    "uploaded_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bank_statement_uploads_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "bank_statement_uploads_shop_id_created_at_idx" ON "bank_statement_uploads"("shop_id", "created_at");

ALTER TABLE "bank_statement_uploads" ADD CONSTRAINT "bank_statement_uploads_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "bank_statement_uploads" ADD CONSTRAINT "bank_statement_uploads_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "bank_statement_lines" (
    "id" TEXT NOT NULL,
    "upload_id" TEXT NOT NULL,
    "shop_id" TEXT NOT NULL,
    "transaction_date" TIMESTAMP(3) NOT NULL,
    "description" TEXT NOT NULL,
    "reference" TEXT,
    "direction" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "balance" DECIMAL(12,2),
    "match_status" TEXT NOT NULL DEFAULT 'unmatched',
    "matched_entity_type" TEXT,
    "matched_entity_id" TEXT,
    "match_confidence" INTEGER,
    "match_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bank_statement_lines_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "bank_statement_lines_upload_id_match_status_idx" ON "bank_statement_lines"("upload_id", "match_status");
CREATE INDEX "bank_statement_lines_shop_id_transaction_date_idx" ON "bank_statement_lines"("shop_id", "transaction_date");

ALTER TABLE "bank_statement_lines" ADD CONSTRAINT "bank_statement_lines_upload_id_fkey" FOREIGN KEY ("upload_id") REFERENCES "bank_statement_uploads"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "bank_statement_lines" ADD CONSTRAINT "bank_statement_lines_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
