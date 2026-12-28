"use client";

import { ColumnDef } from "@tanstack/react-table";
import { ArrowUpDown, MoreHorizontal, ShoppingCart } from "lucide-react";
import { useState, useEffect } from "react";
import { products } from "@/lib/api";
import toast from "react-hot-toast";

import { Button } from "../../components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Checkbox } from "@/components/ui/checkbox";
import { useModal } from "@/hooks/useModal";
import { Modal } from "@/components/ui/modal/index";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { QuantityInput } from "./addProduct";
import QuickSell from "@/components/sales/QuickSell";
import BarcodeScanner from "@/components/common/BarcodeScanner";
import { Camera, X as XIcon } from "lucide-react";

// This type is used to define the shape of our data.
// You can use a Zod schema here if you want.
export type Product = {
  id: string;
  name: string;
  stock: number;
  unitLabel?: string;
  allowDecimalQty?: boolean;
  price: string;
  costPrice?: string;
  created_at: string;
  category: string;
  dealer?: string;
  barcode?: string | null;
  packSize?: number;
  packName?: string | null;
  packPrice?: string | number | null;
};

const formSchema = z.object({
  product_name: z.string().min(2, {
    error: "Product name must be at least 2 characters.",
  }),
  category: z.string().min(2, {
    error: "Category name must be at least 2 characters.",
  }),
  stock: z.number().min(0, {
    error: "Stock must be at least 0",
  }),
  price: z.string().min(2, {
    error: "Price must be at least 2 characters.",
  }),
  cost_price: z.string().optional(),
  barcode: z.string().optional(),
  pack_size: z.number().int().min(1).default(1),
  pack_name: z.string().optional(),
  pack_price: z.string().optional(),
});

export const columns: ColumnDef<Product>[] = [
  // ... existing check box column ...
  {
    id: "select",
    header: ({ table }) => (
      <Checkbox
        checked={
          table.getIsAllPageRowsSelected() ||
          (table.getIsSomePageRowsSelected() && "indeterminate")
        }
        onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
        aria-label="Select all"
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        onCheckedChange={(value) => row.toggleSelected(!!value)}
        aria-label="Select row"
      />
    ),
    enableSorting: false,
    enableHiding: false,
  },
  {
    accessorKey: "name",
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="text-theme-xs"
        >
          Product
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      );
    },
  },
  {
    accessorKey: "stock",
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="text-theme-xs"
        >
          Stock
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      );
    },
    cell: ({ row }) => {
      const stock = Number(row.getValue("stock"));
      const unit = row.original.unitLabel || "pcs";
      const displayStock = Number.isInteger(stock)
        ? String(stock)
        : stock.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
      return (
        <div className="font-medium tabular-nums">
          {displayStock}{" "}
          <span className="text-xs font-normal text-gray-500 dark:text-gray-400">
            {unit}
          </span>
        </div>
      );
    },
  },
  {
    accessorKey: "category",
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="text-theme-xs"
        >
          Category
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      );
    },
  },
  {
    accessorKey: "price",
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="text-theme-xs"
        >
          Price
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      );
    },
    cell: ({ row }) => {
      const amount = parseFloat(row.getValue("price"));
      const unit = row.original.unitLabel || "pcs";
      const formatted = new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: "NGN",
      }).format(amount);

      return (
        <div className="text-left font-medium tabular-nums">
          {formatted}
          <span className="text-xs font-normal text-gray-500 dark:text-gray-400">
            {" "}/ {unit}
          </span>
        </div>
      );
    },

  },
  {
    accessorKey: "costPrice",
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="text-theme-xs text-gray-500"
        >
          Cost (Hidden)
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      );
    },
    cell: ({ row }) => {
      const amount = parseFloat(row.getValue("costPrice") || "0");
      if (!amount) return <div className="text-left font-medium text-gray-400">-</div>;

      const formatted = new Intl.NumberFormat("en-NG", {
        style: "currency",
        currency: "NGN",
      }).format(amount);

      return <div className="text-left font-medium text-gray-500">{formatted}</div>;
    },
  },
  // ... rest of columns ...
  {
    accessorKey: "created_at",
    header: ({ column }) => {
      return (
        <Button
          variant="ghost"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
          className="text-theme-xs"
        >
          Created At
          <ArrowUpDown className="ml-2 h-4 w-4" />
        </Button>
      );
    },
    cell: ({ row }) => {
      const timestamp = new Date(row.getValue("created_at"));
      console.log(timestamp);
      const formatted = new Intl.DateTimeFormat("en-NG", {
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(timestamp as any);

      console.log(formatted); // e.g. "Sep 4, 2025, 1:34:56 PM GMT+1"
      return <div className="font-medium">{formatted}</div>;
    },
  },
  {
    id: "quick-sell",
    header: () => <div className="text-center">Quick Sell</div>,
    cell: ({ row }) => {
      const product = row.original;
      const [showQuickSell, setShowQuickSell] = useState(false);

      return (
        <>
          <div className="text-center">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowQuickSell(true)}
              className="h-8 px-3 text-blue-600 hover:text-blue-700 hover:bg-blue-50 dark:text-blue-400 dark:hover:text-blue-300 dark:hover:bg-blue-900/20"
            >
              <ShoppingCart className="h-4 w-4 mr-1" />
              Sell
            </Button>
          </div>
          {showQuickSell && (
            <QuickSell
              product={product}
              onClose={() => setShowQuickSell(false)}
              onSuccess={() => {
                // Data refreshed via context in QuickSell
              }}
            />
          )}
        </>
      );
    },
  },
  {
    id: "actions",
    cell: ({ row }) => {
      const product = row.original;
      const { openModal, isOpen, closeModal } = useModal();
      const [scannerOpen, setScannerOpen] = useState(false);
      const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
        defaultValues: {
          product_name: product.name,
          category: product.category,
          stock: product.stock,
          price: product.price,
          cost_price: product.costPrice || "",
          barcode: product.barcode || "",
          pack_size: product.packSize || 1,
          pack_name: product.packName || "",
          pack_price: product.packPrice?.toString() || "",
        },
      });

      // Reset form when modal opens to ensure fresh data
      useEffect(() => {
        if (isOpen) {
          form.reset({
            product_name: product.name,
            category: product.category,
            stock: product.stock,
            price: product.price,
            cost_price: product.costPrice || "",
            barcode: product.barcode || "",
            pack_size: product.packSize || 1,
            pack_name: product.packName || "",
            pack_price: product.packPrice?.toString() || "",
          });
        }
      }, [isOpen, product, form]);

      async function onSubmit(values: z.infer<typeof formSchema>) {
        try {
          await products.update(product.id, {
            name: values.product_name,
            categoryName: values.category,
            stock: values.stock,
            price: parseFloat(values.price),
            costPrice: values.cost_price ? parseFloat(values.cost_price) : undefined,
            barcode: values.barcode?.trim() || null,
            packSize: values.pack_size,
            packName: values.pack_name?.trim() || null,
            packPrice: values.pack_price ? parseFloat(values.pack_price) : null,
          });
          toast.success("Product updated successfully");
          closeModal();
          // Optional: Refresh data logic here if creating a context or prop
          // Optional: Refresh data logic here if creating a context or prop
          // window.location.reload();
        } catch (error) {
          console.error(error);
          toast.error("Failed to update product");
        }
      }

      return (
        <div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-8 w-8 p-0">
                <span className="sr-only">Open menu</span>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Actions</DropdownMenuLabel>
              <DropdownMenuItem
                onClick={() => navigator.clipboard.writeText(product.id)}
              >
                Copy Product ID
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => openModal()}>
                Restock
              </DropdownMenuItem>
              <DropdownMenuItem>Delete Product</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Modal isOpen={isOpen} onClose={closeModal} className="max-w-2xl">
            <div className="p-6 lg:p-10 max-h-[80%] overflow-y-auto">
              <div className="flex flex-col px-2 overflow-y-auto max-h-[80%] custom-scrollbar">
                <div>
                  <h5 className="mb-2 font-semibold text-gray-800 modal-title text-theme-xl dark:text-white/90 lg:text-2xl">
                    Restock Product
                  </h5>
                  <p className="text-sm text-gray-500 dark:text-gray-400">
                    Update stock quantity and product details
                  </p>
                </div>
                <Form {...form}>
                  <form
                    onSubmit={form.handleSubmit(onSubmit)}
                    className="space-y-8 mt-5"
                  >
                    <div className="flex w-full gap-5">
                      <FormField
                        control={form.control}
                        name="product_name"
                        render={({ field }) => (
                          <FormItem className="flex-1">
                            <FormLabel>Product Name</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="Enter Product Name"
                                {...field}
                                className="w-full"
                              />
                            </FormControl>
                            <FormDescription>
                              This is the name of the product.
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="category"
                        render={({ field }) => (
                          <FormItem className="flex-1">
                            <FormLabel>Category</FormLabel>
                            <FormControl>
                              <Input
                                placeholder="Enter Category"
                                {...field}
                                className="w-full"
                              />
                            </FormControl>
                            <FormDescription>
                              This is the category the product belongs to.
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <div className="flex w-full gap-5">
                      <FormField
                        control={form.control}
                        name="price"
                        render={({ field }) => (
                          <FormItem className="flex-1">
                            <FormLabel>Price</FormLabel>
                            <FormControl>
                              <Input placeholder="₦" {...field} className="w-full" />
                            </FormControl>
                            <FormDescription>
                              The selling price.
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="cost_price"
                        render={({ field }) => (
                          <FormItem className="flex-1">
                            <FormLabel>Cost Price</FormLabel>
                            <FormControl>
                              <Input placeholder="₦" {...field} className="w-full" />
                            </FormControl>
                            <FormDescription>
                              Used for profit calculation.
                            </FormDescription>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 rounded-md border border-dashed border-gray-300 dark:border-gray-700 p-4">
                      <FormField control={form.control} name="pack_size" render={({ field }) => (
                        <FormItem><FormLabel>Pieces per pack</FormLabel><FormControl><Input type="number" min={1} step={1} value={field.value || 1} onChange={(e) => field.onChange(Math.max(1, parseInt(e.target.value) || 1))} /></FormControl><FormMessage /></FormItem>
                      )} />
                      <FormField control={form.control} name="pack_name" render={({ field }) => (
                        <FormItem><FormLabel>Pack name</FormLabel><FormControl><Input placeholder="crate, carton..." {...field} value={field.value || ""} /></FormControl><FormMessage /></FormItem>
                      )} />
                      <FormField control={form.control} name="pack_price" render={({ field }) => (
                        <FormItem><FormLabel>Wholesale pack price</FormLabel><FormControl><Input type="number" min={1} step="0.01" placeholder="Optional" {...field} value={field.value || ""} /></FormControl><FormMessage /></FormItem>
                      )} />
                    </div>
                    <FormField
                      control={form.control}
                      name="barcode"
                      render={({ field }) => (
                        <FormItem className="flex-1">
                          <FormLabel>Barcode / SKU (Optional)</FormLabel>
                          <FormControl>
                            <div className="flex gap-2">
                              <Input
                                placeholder="Scan or type barcode"
                                {...field}
                                value={field.value || ""}
                                className="w-full"
                              />
                              {field.value ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  onClick={() => field.onChange("")}
                                  title="Clear barcode"
                                >
                                  <XIcon className="h-4 w-4" />
                                </Button>
                              ) : null}
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() => setScannerOpen(true)}
                                className="shrink-0"
                              >
                                <Camera className="h-4 w-4 mr-1" />
                                Scan
                              </Button>
                            </div>
                          </FormControl>
                          <FormDescription>
                            Enables quick-sell by scan on this product.
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="stock"
                      render={({ field }) => (
                        <FormItem className="flex-1">
                          <FormLabel>Stock Quantity</FormLabel>
                          <FormControl>
                            <QuantityInput
                              value={field.value ?? 0}
                              onChange={field.onChange}
                            />
                          </FormControl>
                          <FormDescription>
                            This is the available stock for the product.
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button type="submit">Save Changes</Button>
                  </form>
                </Form>
              </div>
            </div>
          </Modal>
          <BarcodeScanner
            open={scannerOpen}
            onClose={() => setScannerOpen(false)}
            onScan={(code) => {
              form.setValue("barcode", code, { shouldDirty: true, shouldValidate: true });
              toast.success(`Barcode captured: ${code}`);
              setScannerOpen(false);
            }}
            title="Scan product barcode"
          />
        </div>
      );
    },
  },
];
