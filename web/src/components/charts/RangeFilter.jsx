import { Segmented } from 'antd';

// Bộ lọc khoảng thời gian, đặt một hàng phía trên mọi biểu đồ mà nó áp dụng
export default function RangeFilter({ value, onChange }) {
  return (
    <div className="chart-filters">
      <span className="chart-filters__label">Khoảng thời gian</span>
      <Segmented
        value={value}
        onChange={onChange}
        options={[
          { label: '4 tuần', value: 4 },
          { label: '8 tuần', value: 8 },
          { label: '12 tuần', value: 12 }
        ]}
      />
    </div>
  );
}
