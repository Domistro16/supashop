ALTER TABLE "sale_items" ADD COLUMN "unit_mode" TEXT;
ALTER TABLE "sale_items" ADD COLUMN "pack_quantity" INTEGER;
ALTER TABLE "sale_items" ADD COLUMN "pack_size" INTEGER;
ALTER TABLE "sale_items" ADD COLUMN "pack_name" TEXT;
ALTER TABLE "sale_items" ADD COLUMN "pack_price" DECIMAL(10,2);
ALTER TABLE "products" ADD COLUMN "pack_price" DECIMAL(10,2);
