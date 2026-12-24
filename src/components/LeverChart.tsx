import type { FC } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";
import type { OptimizationReport } from "../shared/types.ts";

interface LeverChartProps {
  report: OptimizationReport;
}

function fmtUsd(value: number): string {
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

export const LeverChart: FC<LeverChartProps> = ({ report }) => {
  const data = [
    {
      name: "Model downgrade",
      savings: Number(report.leverTotals.downgrade.toFixed(2)),
      fill: "#0f766e",
    },
    {
      name: "Smart routing",
      savings: Number(report.leverTotals.routing.toFixed(2)),
      fill: "#0d9488",
    },
    {
      name: "Prompt caching",
      savings: Number(report.leverTotals.caching.toFixed(2)),
      fill: "#14b8a6",
    },
    {
      name: "Batch pricing",
      savings: Number(report.leverTotals.batch.toFixed(2)),
      fill: "#334155",
    },
    {
      name: "Committed (20%)",
      savings: Number(report.leverTotals.committed.toFixed(2)),
      fill: "#065f46",
    },
  ];

  const hasAny = data.some((d) => d.savings > 0.01);

  if (!hasAny) {
    return (
      <div className="py-10 text-center text-sm text-slate-500">
        No material savings levers remain at current list pricing.
      </div>
    );
  }

  return (
    <div className="w-full h-[260px]" role="img" aria-label="Monthly savings contribution by optimization lever">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 8, right: 28, left: 16, bottom: 8 }}
        >
          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
          <XAxis
            type="number"
            tickFormatter={(v: number) => fmtUsd(v)}
            tick={{ fontSize: 12, fill: "#475569", fontFamily: "JetBrains Mono, monospace" }}
            axisLine={{ stroke: "#cbd5e1" }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={132}
            tick={{ fontSize: 12, fill: "#1e293b", fontWeight: 500 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: "#f1f5f9" }}
            formatter={(value) => [
              `${fmtUsd(Number(value ?? 0))}/mo`,
              "Monthly savings",
            ]}
            contentStyle={{
              backgroundColor: "#0f172a",
              border: "none",
              borderRadius: "8px",
              color: "#ffffff",
              fontSize: "12px",
              fontFamily: "JetBrains Mono, monospace",
            }}
            itemStyle={{ color: "#ffffff" }}
            labelStyle={{ color: "#cbd5e1", marginBottom: "2px" }}
          />
          <Bar dataKey="savings" radius={[0, 6, 6, 0]} barSize={26}>
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
