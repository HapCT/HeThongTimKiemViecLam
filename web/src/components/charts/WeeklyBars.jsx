import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { CHART, shortDate } from '../../utils/chartTheme';

// Tooltip: con số đi trước, tên chuỗi đi sau; khoá màu bằng vạch ngắn
function WeekTooltip({ active, payload, label, series }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <p className="chart-tooltip__title">Tuần từ {shortDate(label)}</p>
      {series.map((s) => {
        const row = payload.find((p) => p.dataKey === s.key);
        return (
          <p key={s.key} className="chart-tooltip__row">
            <span className="chart-tooltip__key" style={{ background: s.color }} />
            <strong>{row?.value ?? 0}</strong>
            <span>{s.label}</span>
          </p>
        );
      })}
    </div>
  );
}

export default function WeeklyBars({ data, series }) {
  const stacked = series.length > 1;
  return (
    <ResponsiveContainer>
      <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -20 }} barCategoryGap="28%">
        <CartesianGrid vertical={false} stroke={CHART.grid} />
        <XAxis
          dataKey="week_start"
          tickFormatter={shortDate}
          tick={{ fill: CHART.axis, fontSize: 12 }}
          axisLine={{ stroke: CHART.grid }}
          tickLine={false}
          interval="preserveStartEnd"
          minTickGap={8}
        />
        <YAxis allowDecimals={false} tick={{ fill: CHART.axis, fontSize: 12 }} axisLine={false} tickLine={false} width={44} />
        <Tooltip content={<WeekTooltip series={series} />} cursor={{ fill: 'rgba(28, 43, 39, 0.05)' }} />
        {series.map((s, i) => (
          <Bar
            key={s.key}
            dataKey={s.key}
            name={s.label}
            stackId={stacked ? 'week' : undefined}
            fill={s.color}
            maxBarSize={24}
            // Bo 4px ở đầu dữ liệu (chỉ chuỗi trên cùng khi xếp chồng), vuông ở đáy
            radius={!stacked || i === series.length - 1 ? [4, 4, 0, 0] : 0}
            stroke="#FFFFFF"
            strokeWidth={stacked ? 1 : 0}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
