ALTER TABLE "customers" ADD COLUMN "credit_approved" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "customers" ADD COLUMN "credit_limit" DECIMAL(10,2) NOT NULL DEFAULT 0;
ALTER TABLE "customers" ADD COLUMN "credit_due_days" INTEGER NOT NULL DEFAULT 7;
ALTER TABLE "customers" ADD COLUMN "price_list_id" TEXT;
ALTER TABLE "sales" ADD COLUMN "credit_due_date" TIMESTAMP(3);
ALTER TABLE "sales" ADD COLUMN "delivery_address" TEXT;
ALTER TABLE "sales" ADD COLUMN "delivery_fee" DECIMAL(10,2) NOT NULL DEFAULT 0;
ALTER TABLE "sales" ADD COLUMN "delivery_recipient" TEXT;
ALTER TABLE "sales" ADD COLUMN "rider_name" TEXT;
ALTER TABLE "sales" ADD COLUMN "dispatched_at" TIMESTAMP(3);
ALTER TABLE "sales" ADD COLUMN "delivered_at" TIMESTAMP(3);
ALTER TABLE "sales" ADD COLUMN "proof_of_delivery" TEXT;
ALTER TABLE "sale_items" ADD COLUMN "product_unit_id" TEXT;
ALTER TABLE "purchase_orders" ADD COLUMN "supplier_invoice_number" TEXT;
ALTER TABLE "purchase_orders" ADD COLUMN "expected_at" TIMESTAMP(3);
ALTER TABLE "purchase_orders" ADD COLUMN "transport_cost" DECIMAL(10,2) NOT NULL DEFAULT 0;
ALTER TABLE "purchase_orders" ADD COLUMN "amount_paid" DECIMAL(10,2) NOT NULL DEFAULT 0;
ALTER TABLE "purchase_orders" ADD COLUMN "due_date" TIMESTAMP(3);

CREATE TABLE "product_units" (
  "id" TEXT NOT NULL, "product_id" TEXT NOT NULL, "name" TEXT NOT NULL,
  "conversion_factor" INTEGER NOT NULL DEFAULT 1, "selling_price" DECIMAL(10,2) NOT NULL,
  "purchase_cost" DECIMAL(10,2), "sku" TEXT, "barcode" TEXT,
  "minimum_order_qty" INTEGER NOT NULL DEFAULT 1, "order_multiple" INTEGER NOT NULL DEFAULT 1,
  "is_default" BOOLEAN NOT NULL DEFAULT false, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL, CONSTRAINT "product_units_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "product_units_product_id_name_key" ON "product_units"("product_id", "name");
CREATE INDEX "product_units_product_id_idx" ON "product_units"("product_id");
ALTER TABLE "product_units" ADD CONSTRAINT "product_units_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "product_unit_price_tiers" (
  "id" TEXT NOT NULL, "product_unit_id" TEXT NOT NULL, "min_quantity" INTEGER NOT NULL,
  "max_quantity" INTEGER, "price" DECIMAL(10,2) NOT NULL,
  CONSTRAINT "product_unit_price_tiers_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "product_unit_price_tiers_product_unit_id_min_quantity_key" ON "product_unit_price_tiers"("product_unit_id", "min_quantity");
ALTER TABLE "product_unit_price_tiers" ADD CONSTRAINT "product_unit_price_tiers_product_unit_id_fkey" FOREIGN KEY ("product_unit_id") REFERENCES "product_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "price_lists" (
  "id" TEXT NOT NULL, "shop_id" TEXT NOT NULL, "name" TEXT NOT NULL,
  "is_default" BOOLEAN NOT NULL DEFAULT false, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL, CONSTRAINT "price_lists_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "price_lists_shop_id_name_key" ON "price_lists"("shop_id", "name");
ALTER TABLE "price_lists" ADD CONSTRAINT "price_lists_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "customers" ADD CONSTRAINT "customers_price_list_id_fkey" FOREIGN KEY ("price_list_id") REFERENCES "price_lists"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "price_list_unit_prices" (
  "id" TEXT NOT NULL, "price_list_id" TEXT NOT NULL, "product_unit_id" TEXT NOT NULL,
  "price" DECIMAL(10,2) NOT NULL, CONSTRAINT "price_list_unit_prices_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "price_list_unit_prices_price_list_id_product_unit_id_key" ON "price_list_unit_prices"("price_list_id", "product_unit_id");
ALTER TABLE "price_list_unit_prices" ADD CONSTRAINT "price_list_unit_prices_price_list_id_fkey" FOREIGN KEY ("price_list_id") REFERENCES "price_lists"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "price_list_unit_prices" ADD CONSTRAINT "price_list_unit_prices_product_unit_id_fkey" FOREIGN KEY ("product_unit_id") REFERENCES "product_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "stock_movements" (
  "id" TEXT NOT NULL, "shop_id" TEXT NOT NULL, "product_id" TEXT NOT NULL, "quantity_delta" INTEGER NOT NULL,
  "movement_type" TEXT NOT NULL, "reference_type" TEXT, "reference_id" TEXT, "notes" TEXT,
  "created_by_id" TEXT, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "stock_movements_shop_id_product_id_created_at_idx" ON "stock_movements"("shop_id", "product_id", "created_at");
CREATE INDEX "stock_movements_reference_type_reference_id_idx" ON "stock_movements"("reference_type", "reference_id");
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "stock_reservations" (
  "id" TEXT NOT NULL, "sale_id" TEXT NOT NULL, "expires_at" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'active', "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_reservations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "stock_reservations_sale_id_key" ON "stock_reservations"("sale_id");
CREATE INDEX "stock_reservations_status_expires_at_idx" ON "stock_reservations"("status", "expires_at");
ALTER TABLE "stock_reservations" ADD CONSTRAINT "stock_reservations_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TABLE "stock_reservation_items" (
  "id" TEXT NOT NULL, "reservation_id" TEXT NOT NULL, "product_id" TEXT NOT NULL, "quantity" INTEGER NOT NULL,
  CONSTRAINT "stock_reservation_items_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "stock_reservation_items_reservation_id_product_id_key" ON "stock_reservation_items"("reservation_id", "product_id");
ALTER TABLE "stock_reservation_items" ADD CONSTRAINT "stock_reservation_items_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "stock_reservations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "stock_reservation_items" ADD CONSTRAINT "stock_reservation_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "sale_returns" (
  "id" TEXT NOT NULL, "sale_id" TEXT NOT NULL, "shop_id" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'requested',
  "reason" TEXT NOT NULL, "refund_total" DECIMAL(10,2) NOT NULL DEFAULT 0, "requested_by" TEXT NOT NULL,
  "approved_by" TEXT, "approved_at" TIMESTAMP(3), "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sale_returns_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "sale_returns_shop_id_status_idx" ON "sale_returns"("shop_id", "status");
ALTER TABLE "sale_returns" ADD CONSTRAINT "sale_returns_sale_id_fkey" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sale_returns" ADD CONSTRAINT "sale_returns_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TABLE "sale_return_items" (
  "id" TEXT NOT NULL, "sale_return_id" TEXT NOT NULL, "product_id" TEXT NOT NULL, "quantity" INTEGER NOT NULL,
  "restockable" BOOLEAN NOT NULL DEFAULT true, CONSTRAINT "sale_return_items_pkey" PRIMARY KEY ("id")
);
ALTER TABLE "sale_return_items" ADD CONSTRAINT "sale_return_items_sale_return_id_fkey" FOREIGN KEY ("sale_return_id") REFERENCES "sale_returns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sale_return_items" ADD CONSTRAINT "sale_return_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "stock_adjustments" (
  "id" TEXT NOT NULL, "shop_id" TEXT NOT NULL, "product_id" TEXT NOT NULL, "quantity_delta" INTEGER NOT NULL,
  "reason" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'requested', "requested_by" TEXT NOT NULL,
  "approved_by" TEXT, "approved_at" TIMESTAMP(3), "notes" TEXT, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "stock_adjustments_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "stock_adjustments_shop_id_status_idx" ON "stock_adjustments"("shop_id", "status");
ALTER TABLE "stock_adjustments" ADD CONSTRAINT "stock_adjustments_shop_id_fkey" FOREIGN KEY ("shop_id") REFERENCES "shops"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "stock_adjustments" ADD CONSTRAINT "stock_adjustments_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_product_unit_id_fkey" FOREIGN KEY ("product_unit_id") REFERENCES "product_units"("id") ON DELETE SET NULL ON UPDATE CASCADE;
