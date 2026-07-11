import { useAuth } from "@/auth";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useDataRefresh } from "@/context/DataRefreshContext";
import { Store } from "lucide-react";
import { useState } from "react";

export function ShopSelector() {
  const { shops, currentShop, setCurrentShop } = useAuth();
  const { refreshAll } = useDataRefresh();
  const [isSwitching, setIsSwitching] = useState(false);

  if (shops.length <= 1) {
    return null; // Don't show selector if user only has one shop
  }

  const handleShopChange = async (value: string) => {
    if (value === currentShop?.id || isSwitching) return;

    setIsSwitching(true);
    setCurrentShop(value);

    try {
      await refreshAll();
    } catch (error) {
      console.error("Failed to refresh data after shop switch:", error);
    } finally {
      setIsSwitching(false);
    }
  };

  return (
    <div className="flex min-w-0 items-center gap-2">
      <Store className="h-4 w-4 shrink-0 text-gray-500 dark:text-gray-400" />
      <Select
        value={currentShop?.id || ""}
        onValueChange={handleShopChange}
        disabled={isSwitching}
      >
        <SelectTrigger className="h-9 w-[180px] border-gray-200 bg-white text-gray-800 dark:border-gray-800 dark:bg-white/[0.03] dark:text-white/90 sm:w-[220px]">
          <SelectValue placeholder={isSwitching ? "Switching shop..." : "Select shop"} />
        </SelectTrigger>
        <SelectContent>
          {shops.map((shop) => (
            <SelectItem key={shop.id} value={shop.id}>
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-medium">{shop.name}</span>
                <span className="text-xs text-gray-500 capitalize dark:text-gray-400">
                  {shop.role}
                </span>
              </div>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
