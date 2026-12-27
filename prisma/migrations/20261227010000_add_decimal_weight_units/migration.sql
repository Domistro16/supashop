-- Support fractional/weight quantities (e.g. kg for meat/bulk supply) across inventory and sales
ALTER TABLE "products" ADD COLUMN "unit_label" TEXT NOT NULL DEFAULT 'pcs';
ALTER TABLE "products" ADD COLUMN "allow_decimal_qty" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "products" ALTER COLUMN "stock" TYPE DECIMAL(12,3) USING "stock"::DECIMAL(12,3);
ALTER TABLE "products" ALTER COLUMN "stock" SET DEFAULT 0;

ALTER TABLE "sale_items" ALTER COLUMN "quantity" TYPE DECIMAL(12,3) USING "quantity"::DECIMAL(12,3);
ALTER TABLE "stock_movements" ALTER COLUMN "quantity_delta" TYPE DECIMAL(12,3) USING "quantity_delta"::DECIMAL(12,3);
ALTER TABLE "stock_adjustments" ALTER COLUMN "quantity_delta" TYPE DECIMAL(12,3) USING "quantity_delta"::DECIMAL(12,3);
ALTER TABLE "stock_reservation_items" ALTER COLUMN "quantity" TYPE DECIMAL(12,3) USING "quantity"::DECIMAL(12,3);
ALTER TABLE "sale_return_items" ALTER COLUMN "quantity" TYPE DECIMAL(12,3) USING "quantity"::DECIMAL(12,3);
ALTER TABLE "stock_transfer_items" ALTER COLUMN "quantity" TYPE DECIMAL(12,3) USING "quantity"::DECIMAL(12,3);
ALTER TABLE "purchase_order_items" ALTER COLUMN "quantity_ordered" TYPE DECIMAL(12,3) USING "quantity_ordered"::DECIMAL(12,3);
ALTER TABLE "purchase_order_items" ALTER COLUMN "quantity_received" TYPE DECIMAL(12,3) USING "quantity_received"::DECIMAL(12,3);
ALTER TABLE "purchase_order_items" ALTER COLUMN "quantity_received" SET DEFAULT 0;
