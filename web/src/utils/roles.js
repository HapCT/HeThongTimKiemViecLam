// Tên và trang chính của từng vai trò, dùng chung cho Navbar, đăng nhập và kiểm quyền trang
export const ROLES = {
  candidate: { label: 'Sinh viên', home: '/jobs', homeText: 'Tìm việc làm' },
  company: { label: 'Doanh nghiệp', home: '/company/dashboard', homeText: 'Đến trang doanh nghiệp', tagColor: 'cyan' },
  lecturer: { label: 'Giảng viên', home: '/lecturer/internships', homeText: 'Đến trang giảng viên', tagColor: 'green' },
  admin: { label: 'Quản trị viên', home: '/admin/dashboard', homeText: 'Đến trang quản trị', tagColor: 'red' }
};

// Trang theo dõi thực tập của từng vai trò
export const internshipsPath = (role) => (role === 'candidate' ? '/candidate/internship' : `/${role}/internships`);
