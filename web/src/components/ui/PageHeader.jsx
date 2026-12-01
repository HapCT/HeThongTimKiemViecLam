import './ui.css';

// Đầu trang thống nhất: tiêu đề, một câu mô tả, nút hành động bên phải
export default function PageHeader({ title, description, actions, children }) {
  return (
    <header className="page-header">
      <div className="page-header__text">
        <h1 className="page-header__title display">{title}</h1>
        {description && <p className="page-header__desc">{description}</p>}
        {children}
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </header>
  );
}
