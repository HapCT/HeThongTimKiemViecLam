import { Suspense, lazy } from 'react';
import { shortDate } from '../../utils/chartTheme';
import LoadBoundary, { PartFailed } from '../LoadBoundary';

// Thư viện vẽ biểu đồ nặng nên tải sau: chú giải, bảng số liệu và phần còn lại của trang hiện trước
const WeeklyBars = lazy(() => import('./WeeklyBars'));

/**
 * Cột theo tuần. series: [{ key, label, color }]; từ 2 chuỗi thì xếp chồng và hiện chú giải.
 * Kèm bảng số liệu (trong <details>) để không phụ thuộc vào rê chuột hay màu.
 */
export default function WeeklyBarChart({ data, series, height = 220, caption }) {
  const stacked = series.length > 1;
  return (
    <figure className="weekly-chart">
      {stacked && (
        <ul className="chart-legend">
          {series.map((s) => (
            <li key={s.key}><span className="chart-legend__swatch" style={{ background: s.color }} />{s.label}</li>
          ))}
        </ul>
      )}
      <div style={{ width: '100%', height }} role="img" aria-label={caption}>
        <LoadBoundary fallback={<PartFailed />}>
          <Suspense fallback={null}>
            <WeeklyBars data={data} series={series} />
          </Suspense>
        </LoadBoundary>
      </div>
      <details className="chart-table">
        <summary>Xem dạng bảng</summary>
        <table>
          <thead>
            <tr><th scope="col">Tuần từ</th>{series.map((s) => <th key={s.key} scope="col">{s.label}</th>)}</tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr key={row.week_start}>
                <th scope="row">{shortDate(row.week_start)}</th>
                {series.map((s) => <td key={s.key}>{row[s.key]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
