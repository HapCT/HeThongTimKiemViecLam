import React from 'react';
import { Link } from 'react-router-dom';
import './Footer.css';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="app-container site-footer__grid">
        <div>
          <div className="site-footer__brand display">Find Jobs</div>
          <p className="site-footer__about">
            Hệ thống hỗ trợ tìm kiếm việc làm và thực tập cho sinh viên Trường Đại học Sư phạm Kỹ thuật Hưng Yên.
            Tin tuyển dụng được Khoa Công nghệ Thông tin duyệt trước khi đăng.
          </p>
        </div>

        <nav aria-label="Liên kết chân trang">
          <h2>Cho sinh viên</h2>
          <ul>
            <li><Link to="/jobs">Tìm việc làm, thực tập</Link></li>
            <li><Link to="/companies">Doanh nghiệp</Link></li>
            <li><Link to="/register">Tạo tài khoản</Link></li>
          </ul>
        </nav>

        <div>
          <h2>Đồ án 4</h2>
          <ul>
            <li>Khoa Công nghệ Thông tin, UTEHY</li>
            <li>Giảng viên hướng dẫn: ThS. Nguyễn Hoàng Điệp</li>
            <li>React, Node.js (Express), MySQL, Expo</li>
          </ul>
        </div>
      </div>
      <div className="app-container site-footer__bottom">© 2026 Find Jobs</div>
    </footer>
  );
}
