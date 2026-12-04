import type { Status } from "@/lib/calc";

const color: Record<Status, string> = { Safe: "var(--safe)", Careful: "var(--careful)", Danger: "var(--danger)" };

/** Half-circle slab gauge from 0 to 200 units. */
export function SlabGauge({ used, status, label = "units used" }: { used: number; status: Status; label?: string }) {
  const r = 80, cx = 100, cy = 100, len = Math.PI * r;
  const pct = Math.min(1, used / 200);
  const arc = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;
  return (
    <svg viewBox="0 0 200 120" width="100%" style={{ maxWidth: 240 }} role="img" aria-label={`${used} units used of 200, ${status}`}>
      <path d={arc} fill="none" stroke="var(--n-300)" strokeWidth="16" strokeLinecap="round" />
      <path d={arc} fill="none" stroke={color[status]} strokeWidth="16" strokeLinecap="round" strokeDasharray={`${len * pct} ${len}`} />
      <text x="100" y="92" textAnchor="middle" fontSize="34" fontWeight="700" fill="var(--n-900)">{used}</text>
      <text x="100" y="112" textAnchor="middle" fontSize="12" fill="var(--n-500)">{label}</text>
      <text x="20" y="118" textAnchor="middle" fontSize="11" fill="var(--n-500)">0</text>
      <text x="180" y="118" textAnchor="middle" fontSize="11" fill="var(--n-500)">200</text>
    </svg>
  );
}

/** Monthly bar chart with a dashed 200-unit line. */
export function BarChart({ data, height = 160 }: { data: { label: string; units: number }[]; height?: number }) {
  const max = Math.max(260, ...data.map((d) => d.units));
  const w = 320, pad = 18, bw = (w - pad * 2) / data.length;
  const y = (u: number) => height - 20 - (u / max) * (height - 30);
  return (
    <svg viewBox={`0 0 ${w} ${height}`} width="100%" role="img" aria-label="Units per month with the 200-unit line">
      {data.map((d, i) => (
        <g key={i}>
          <rect x={pad + i * bw + 3} y={y(d.units)} width={bw - 6} height={height - 20 - y(d.units)} rx="3"
            fill={d.units > 200 ? "var(--careful)" : "var(--primary-600)"} />
          <text x={pad + i * bw + bw / 2} y={height - 5} textAnchor="middle" fontSize="10" fill="var(--n-500)">{d.label}</text>
        </g>
      ))}
      <line x1={pad} x2={w - pad} y1={y(200)} y2={y(200)} stroke="var(--danger)" strokeDasharray="4 3" strokeWidth="1.5" />
      <text x={w - pad} y={y(200) - 4} textAnchor="end" fontSize="10" fontWeight="600" fill="var(--danger)">200</text>
    </svg>
  );
}
