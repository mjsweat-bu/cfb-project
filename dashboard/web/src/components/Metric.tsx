import type { ReactNode } from "react";

export function Metric({ label, value, sub, help }: { label: string; value: ReactNode; sub?: ReactNode; help?: string }) {
  return (
    <div className="metric" title={help}>
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value}</div>
      {sub && <div className="metric-sub muted">{sub}</div>}
    </div>
  );
}

export const Metrics = ({ children }: { children: ReactNode }) => <div className="metrics">{children}</div>;
