import ComponentCard from "@/components/common/ComponentCard2";
import PageBreadcrumb from "@/components/common/PageBreadCrumb";
import PageMeta from "@/components/common/PageMeta";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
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
import { addProduct } from "@/lib/shopClient";
import { useState, useEffect } from "react";
import { Supplier, Product, products as productsApi } from "@/lib/api";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import SupplierSearchSelect from "@/components/suppliers/SupplierSearchSelect";
import CategorySuggest from "@/components/products/CategorySuggest";
import toast from "react-hot-toast";
import { useDataRefresh } from "@/context/DataRefreshContext";
import BarcodeScanner from "@/components/common/BarcodeScanner";
import { Camera, X as XIcon } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const UNIT_MULTIPLIERS = [
  { label: "Kilograms (kg)", value: "kg", multiplier: 1, unitLabel: "kg", decimal: true },
  { label: "Pieces (pcs)", value: "pieces", multiplier: 1, unitLabel: "pcs", decimal: false },
  { label: "Cartons", value: "carton", multiplier: 1, unitLabel: "carton", decimal: false },
  { label: "Bags", value: "bag", multiplier: 1, unitLabel: "bag", decimal: false },
  { label: "Litres (L)", value: "litre", multiplier: 1, unitLabel: "L", decimal: true },
  { label: "By 6s (pcs)", value: "by6", multiplier: 6, unitLabel: "pcs", decimal: false },
  { label: "By 12s (pcs)", value: "by12", multiplier: 12, unitLabel: "pcs", decimal: false },
  { label: "By 24s (pcs)", value: "by24", multiplier: 24, unitLabel: "pcs", decimal: false },
  { label: "Crates (30 pcs)", value: "crates30", multiplier: 30, unitLabel: "pcs", decimal: false },
];

interface QuantityInputProps {
  value: number;
  onChange: (value: number) => void;
  unitValue?: string;
  onUnitLabelChange?: (unitLabel: string, allowDecimal: boolean) => void;
}

export function QuantityInput({ value, onChange, unitValue, onUnitLabelChange }: QuantityInputProps) {
  const [inputValue, setInputValue] = useState<string>(value?.toString() || "0");
  const [selectedUnit, setSelectedUnit] = useState<string>(unitValue || "kg");

  const activeUnit = UNIT_MULTIPLIERS.find((u) => u.value === selectedUnit) || UNIT_MULTIPLIERS[0];

  useEffect(() => {
    if (activeUnit.multiplier === 1) {
      setInputValue(value?.toString() || "0");
    }
  }, [value, activeUnit.multiplier]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInputValue(val);

    const num = parseFloat(val);
    const safeNum = Number.isFinite(num) ? Math.max(0, num) : 0;
    const totalStock = Math.round(safeNum * activeUnit.multiplier * 1000) / 1000;
    onChange(totalStock);
  };

  const handleUnitChange = (unit: string) => {
    setSelectedUnit(unit);
    const chosen = UNIT_MULTIPLIERS.find((u) => u.value === unit) || UNIT_MULTIPLIERS[0];
    if (onUnitLabelChange) {
      onUnitLabelChange(chosen.unitLabel, chosen.decimal);
    }
    const num = parseFloat(inputValue);
    const safeNum = Number.isFinite(num) ? Math.max(0, num) : 0;
    const totalStock = Math.round(safeNum * chosen.multiplier * 1000) / 1000;
    onChange(totalStock);
  };

  const displayQuantity = parseFloat(inputValue) || 0;
  const totalStock = Math.round(displayQuantity * activeUnit.multiplier * 1000) / 1000;

  return (
    <div className="space-y-3">
      <div className="flex gap-3">
        <div className="flex-1">
          <Input
            type="number"
            min="0"
            step={activeUnit.decimal ? "0.01" : "1"}
            value={inputValue}
            onChange={handleInputChange}
            placeholder={activeUnit.decimal ? "e.g. 125.5" : "Enter quantity"}
            className="w-full"
          />
        </div>
        <div className="w-[180px]">
          <Select value={selectedUnit} onValueChange={handleUnitChange}>
            <SelectTrigger>
              <SelectValue placeholder="Select unit" />
            </SelectTrigger>
            <SelectContent>
              {UNIT_MULTIPLIERS.map((unit) => (
                <SelectItem key={unit.value} value={unit.value}>
                  {unit.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {activeUnit.multiplier > 1 && totalStock > 0 && (
        <div className="text-sm text-gray-600 dark:text-gray-400">
          {displayQuantity} × {activeUnit.multiplier} = <span className="font-semibold text-blue-600 dark:text-blue-400">{totalStock} {activeUnit.unitLabel}</span>
        </div>
      )}
    </div>
  );
}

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
  unit_label: z.string().default("kg"),
  allow_decimal: z.boolean().default(true),
  price: z.string().min(2, {
    error: "Price must be at least 2 characters.",
  }),
  cost_price: z.string().min(1, {
    error: "Cost price is required.",
  }),
  barcode: z.string().optional(),
  pack_size: z.number().int().min(1, {
    error: "Pack size must be at least 1.",
  }).default(1),
  pack_name: z.string().optional(),
  pack_price: z.string().optional(),
});

export default function AddProducts() {
  const [loading, setLoading] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const { refreshProducts } = useDataRefresh();

  // Duplicate product modal state
  const [showDuplicateModal, setShowDuplicateModal] = useState(false);
  const [existingProduct, setExistingProduct] = useState<Product | null>(null);
  const [pendingFormValues, setPendingFormValues] = useState<z.infer<typeof formSchema> | null>(null);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      product_name: "",
      category: "",
      stock: 0,
      unit_label: "kg",
      allow_decimal: true,
      price: "",
      cost_price: "",
      barcode: "",
      pack_size: 1,
      pack_name: "",
      pack_price: "",
    },
  });

  // Function to actually create the product (called after duplicate check)
  async function createProduct(values: z.infer<typeof formSchema>) {
    try {
      const response = await addProduct(
        values.product_name,
        values.category,
        values.stock,
        parseFloat(values.price),
        values.cost_price ? parseFloat(values.cost_price) : undefined,
        selectedSupplier?.id,
        values.barcode?.trim() || null,
        values.pack_size || 1,
        values.pack_name?.trim() || null,
        values.pack_price ? parseFloat(values.pack_price) : null,
        values.unit_label || "kg",
        values.allow_decimal ?? true,
      );

      if (response) {
        setLoading(false);
        form.reset();
        setSelectedSupplier(null);

        // Show success toast
        toast.success(`Product "${values.product_name}" added successfully!`, {
          duration: 3000,
        });

        // Refresh products list
        await refreshProducts();

        // Show low stock warning if stock is 10 or below
        if (values.stock <= 10) {
          toast.error(`Warning: "${values.product_name}" has low stock (${values.stock} ${values.unit_label || "units"})`, {
            duration: 5000,
          });
        }
      }
      console.log("response from addProduct: ", response);
    } catch (error) {
      setLoading(false);
      console.error("Error adding product:", error);
      toast.error("Failed to add product. Please try again.", {
        duration: 4000,
      });
    }
  }

  // Handle updating existing product when duplicate is confirmed
  async function handleUpdateExisting() {
    if (!existingProduct || !pendingFormValues) return;

    setLoading(true);
    setShowDuplicateModal(false);

    try {
      await productsApi.update(existingProduct.id, {
        name: pendingFormValues.product_name,
        categoryName: pendingFormValues.category,
        stock: pendingFormValues.stock,
        unitLabel: pendingFormValues.unit_label || "kg",
        allowDecimalQty: pendingFormValues.allow_decimal ?? true,
        price: parseFloat(pendingFormValues.price),
        costPrice: pendingFormValues.cost_price ? parseFloat(pendingFormValues.cost_price) : undefined,
        supplierId: selectedSupplier?.id,
        barcode: pendingFormValues.barcode?.trim() || null,
        packSize: pendingFormValues.pack_size || 1,
        packName: pendingFormValues.pack_name?.trim() || null,
        packPrice: pendingFormValues.pack_price ? parseFloat(pendingFormValues.pack_price) : null,
      });

      setLoading(false);
      form.reset();
      setSelectedSupplier(null);
      setExistingProduct(null);
      setPendingFormValues(null);

      toast.success(`Product "${pendingFormValues.product_name}" updated successfully!`, {
        duration: 3000,
      });

      await refreshProducts();
    } catch (error) {
      setLoading(false);
      console.error("Error updating product:", error);
      toast.error("Failed to update product. Please try again.", {
        duration: 4000,
      });
    }
  }

  // Handle canceling duplicate modal
  function handleCancelDuplicate() {
    setShowDuplicateModal(false);
    setExistingProduct(null);
    setPendingFormValues(null);
    setLoading(false);
  }

  // Main submit handler - checks for duplicates first
  async function onSubmit(values: z.infer<typeof formSchema>) {
    setLoading(true);
    console.log(values);

    try {
      // Check for existing product with the same name
      const allProducts = await productsApi.getAll();
      const duplicate = allProducts.find(
        (p) => p.name.toLowerCase() === values.product_name.toLowerCase()
      );

      if (duplicate) {
        // Show modal asking if user wants to update
        setExistingProduct(duplicate);
        setPendingFormValues(values);
        setShowDuplicateModal(true);
        setLoading(false);
        return;
      }

      // No duplicate found, proceed with creating
      await createProduct(values);
    } catch (error) {
      setLoading(false);
      console.error("Error checking for duplicates:", error);
      toast.error("Failed to check for existing products. Please try again.", {
        duration: 4000,
      });
    }
  }
  return (
    <div className="container mx-auto py-3 sm:py-5">
      <PageMeta title="Add Product | Supashop" description="Add new products to your inventory" />
      <PageBreadcrumb pageTitle="Add Product" />
      <ComponentCard title={"Product Metadata"} className="text-[40px]">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 sm:space-y-6">
            <div className="flex flex-col sm:flex-row w-full gap-3 sm:gap-4">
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
                      <CategorySuggest
                        productName={form.watch("product_name")}
                        value={field.value}
                        onChange={field.onChange}
                        placeholder="Enter Category"
                        className="w-full px-3 py-2 text-sm border border-gray-200 dark:border-gray-800 rounded-md shadow-sm bg-white dark:bg-white/[0.03] text-gray-800 dark:text-white/90 focus:ring-blue-500 focus:border-blue-500"
                      />
                    </FormControl>
                    <FormDescription>
                      Smart suggestions based on product name and existing categories.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="flex flex-col sm:flex-row w-full gap-3 sm:gap-4">
              <FormField
                control={form.control}
                name="price"
                render={({ field }) => (
                  <FormItem className="flex-1">
                    <FormLabel>Selling Price</FormLabel>
                    <FormControl>
                      <Input placeholder="₦" {...field} className="w-full" />
                    </FormControl>
                    <FormDescription>
                      The price customers will pay.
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
            <div className="flex flex-col sm:flex-row w-full gap-3 sm:gap-4">
              <div className="flex-1">
                <FormLabel>Supplier (Optional)</FormLabel>
                <SupplierSearchSelect
                  selectedSupplier={selectedSupplier}
                  onSelectSupplier={setSelectedSupplier}
                />
                <FormDescription className="mt-2">
                  Search for an existing supplier or create a new one.
                </FormDescription>
              </div>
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
                    Scan the product&apos;s barcode to enable quick-sell by scan.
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
                  <FormLabel>Opening Stock &amp; Unit of Measure</FormLabel>
                  <FormControl>
                    <QuantityInput
                      value={field.value ?? 0}
                      onChange={field.onChange}
                      onUnitLabelChange={(unitLabel, allowDecimal) => {
                        form.setValue("unit_label", unitLabel);
                        form.setValue("allow_decimal", allowDecimal);
                      }}
                    />
                  </FormControl>
                  <FormDescription>
                    Choose Kilograms (kg) for meat/bulk weight (decimals like 125.5 kg supported), or Pieces/Cartons.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border border-dashed border-gray-300 dark:border-gray-700 rounded-md p-4">
              <div className="sm:col-span-2 text-sm font-medium text-gray-700 dark:text-gray-300">
                Pack / Wholesale Unit <span className="text-gray-400 font-normal">(optional)</span>
              </div>
              <FormField
                control={form.control}
                name="pack_size"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Pieces per pack</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={1}
                        step={1}
                        value={field.value || 1}
                        onChange={(e) => field.onChange(Math.max(1, parseInt(e.target.value) || 1))}
                      />
                    </FormControl>
                    <FormDescription>
                      e.g. 12 for a crate of 12
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="pack_name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Pack unit name</FormLabel>
                    <FormControl>
                      <Input
                        type="text"
                        placeholder="crate, carton, dozen, bag..."
                        {...field}
                      />
                    </FormControl>
                    <FormDescription>
                      Label shown in the sell screen
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="pack_price"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Wholesale price per pack <span className="text-gray-400 font-normal">(optional)</span></FormLabel>
                    <FormControl>
                      <Input type="number" min={1} step="0.01" placeholder="e.g. 4200" {...field} value={field.value || ""} />
                    </FormControl>
                    <FormDescription>
                      Charged for each full {form.watch("pack_name") || "pack"}; loose pieces still use the normal selling price.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <Button className="disabled:bg-white/75" type="submit" disabled={loading}>{loading ? '...' : 'Publish Product'}</Button>
          </form>
        </Form>
      </ComponentCard>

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

      {/* Duplicate Product Confirmation Modal */}
      <AlertDialog open={showDuplicateModal} onOpenChange={setShowDuplicateModal}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Product Already Exists</AlertDialogTitle>
            <AlertDialogDescription>
              A product with the name <strong>"{existingProduct?.name}"</strong> already exists.
              Would you like to update the existing product with the new details instead?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleCancelDuplicate}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleUpdateExisting}>Update Existing</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
