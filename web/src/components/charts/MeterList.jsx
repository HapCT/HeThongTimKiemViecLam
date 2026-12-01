import { CHART } from '../../utils/chartTheme';

// Danh sách thanh ngang: tên, thanh, con số. Dùng cho phễu tuyển dụng và xếp hạng ngành.
// items: [{ key, label, value, note? }]; max: giá trị ứng với thanh đầy (mặc định lớn nhất)
export default function MeterList({ items, max, ariaLabel }) {
  const top = max ?? Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="meter-list" aria-label={ariaLabel}>
      {items.map((item) => (
        <li key={item.key}>
          <span className="meter-list__label">{item.label}</span>
          <span className="meter-list__track" aria-hidden="true">
            <span
              className="meter-list__fill"
              style={{ width: `${top ? (item.value / top) * 100 : 0}%`, background: CHART.series1 }}
            />
          </span>
          <span className="meter-list__value">
            <strong>{item.value}</strong>
            {item.note && <span>{item.note}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
