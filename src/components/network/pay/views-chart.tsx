/**
 * The design's makeChart: profile views as a line over the range, with a
 * soft fill, a dashed grid and four date labels. Static SVG from numbers;
 * no user text in it but the labels, which React escapes.
 */
export function ViewsChart({ values, labels, ariaLabel }: { values: number[]; labels: string[]; ariaLabel: string }) {
  const w = 650;
  const h = 220;
  const L = 38;
  const R = 18;
  const T = 14;
  const B = 35;
  const ww = w - L - R;
  const hh = h - T - B;
  const peak = Math.max(4, ...values);
  const magnitude = Math.pow(10, Math.floor(Math.log10(peak / 4)));
  const step = Math.max(1, Math.ceil(peak / 4 / magnitude) * magnitude);
  const scale = step * 4 * 1.1;
  const points = values.map((value, index) => [L + (ww * index) / Math.max(1, values.length - 1), T + hh * (1 - value / scale)] as const);
  const line = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return (
    <svg className="chart" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={ariaLabel}>
      <defs>
        <linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ff783d" stopOpacity=".23" />
          <stop offset="1" stopColor="#ff783d" stopOpacity=".01" />
        </linearGradient>
      </defs>
      {[0, step, step * 2, step * 3, step * 4].map((value) => {
        const y = T + hh * (1 - value / scale);
        return (
          <g key={value}>
            <line x1={L} y1={y} x2={w - R} y2={y} stroke="var(--line)" strokeDasharray="3 4" />
            <text x={L - 8} y={y + 4} textAnchor="end">
              {value}
            </text>
          </g>
        );
      })}
      <polygon points={`${L},${T + hh} ${line} ${w - R},${T + hh}`} fill="url(#chartFill)" />
      <polyline points={line} fill="none" stroke="#ff783d" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
      {values.length <= 31 ? points.map(([x, y], index) => <circle key={index} cx={x} cy={y} r="3" stroke="#ff783d" strokeWidth="1.5" fill="var(--paper)" />) : null}
      {labels.map((label, index) => (
        <text key={index} x={L + (ww * index) / Math.max(1, labels.length - 1)} y={h - 10} textAnchor={index === 0 ? "start" : index === labels.length - 1 ? "end" : "middle"}>
          {label}
        </text>
      ))}
    </svg>
  );
}
