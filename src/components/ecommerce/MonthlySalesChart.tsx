import Chart from "react-apexcharts";
import { ApexOptions } from "apexcharts";
import { useState } from "react";
import { formatCurrency } from "@/utils/formatters";

interface MonthlySalesChartProps {
  sales: number[];
  revenue?: number[];
  year?: number;
}

export default function MonthlySalesChart({
  sales,
  revenue,
  year = new Date().getFullYear(),
}: MonthlySalesChartProps) {
  const [mode, setMode] = useState<"revenue" | "orders">(
    revenue && revenue.length === 12 ? "revenue" : "orders"
  );

  const activeData = mode === "revenue" && revenue ? revenue : sales;

  const options: ApexOptions = {
    colors: [mode === "revenue" ? "#2563EB" : "#10B981"],
    chart: {
      fontFamily: "Outfit, sans-serif",
      type: "bar",
      height: 170,
      toolbar: { show: false },
    },
    plotOptions: {
      bar: {
        horizontal: false,
        columnWidth: "48%",
        borderRadius: 5,
        borderRadiusApplication: "end",
      },
    },
    dataLabels: { enabled: false },
    stroke: { show: true, width: 2, colors: ["transparent"] },
    xaxis: {
      categories: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
      axisBorder: { show: false },
      axisTicks: { show: false },
      labels: { style: { fontSize: "11px" } },
    },
    legend: { show: false },
    yaxis: {
      title: { text: undefined },
      labels: {
        style: { fontSize: "10px" },
        formatter: (val: number) => {
          if (mode === "revenue") {
            if (val >= 1_000_000) return `₦${(val / 1_000_000).toFixed(1)}m`;
            if (val >= 1_000) return `₦${Math.round(val / 1_000)}k`;
            return `₦${Math.round(val)}`;
          }
          return `${Math.round(val)}`;
        },
      },
    },
    grid: {
      yaxis: { lines: { show: true } },
      padding: { left: 0, right: 0 },
    },
    fill: { opacity: 1 },
    tooltip: {
      y: {
        formatter: (val: number) =>
          mode === "revenue" ? formatCurrency(val) : `${val} orders`,
      },
    },
  };

  const series = [
    {
      name: mode === "revenue" ? "Revenue" : "Orders",
      data: activeData,
    },
  ];

  return (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-white px-4 pt-4 pb-2 dark:border-gray-800 dark:bg-white/[0.03]">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div>
          <h3 className="text-sm sm:text-base font-semibold text-gray-800 dark:text-white/90">
            Monthly Performance ({year})
          </h3>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {mode === "revenue" ? "Cash collected per month" : "Orders recorded per month"}
          </p>
        </div>

        {revenue && (
          <div className="inline-flex rounded-lg bg-gray-100 dark:bg-gray-800 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMode("revenue")}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                mode === "revenue"
                  ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-xs"
                  : "text-gray-500 dark:text-gray-400 hover:text-gray-700"
              }`}
            >
              Revenue (₦)
            </button>
            <button
              type="button"
              onClick={() => setMode("orders")}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                mode === "orders"
                  ? "bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-xs"
                  : "text-gray-500 dark:text-gray-400 hover:text-gray-700"
              }`}
            >
              Orders
            </button>
          </div>
        )}
      </div>

      <div className="-mx-2">
        <Chart options={options} series={series} type="bar" height={170} />
      </div>
    </div>
  );
}
