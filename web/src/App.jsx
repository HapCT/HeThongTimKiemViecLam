import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import { ConfigProvider, Spin } from 'antd';
import viVN from 'antd/locale/vi_VN';

import { AuthProvider } from './context/AuthContext';
import { RealtimeProvider } from './context/RealtimeContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ChatbotWidget from './components/ChatbotWidget';
import ProtectedRoute from './components/ProtectedRoute';
import LoadBoundary, { PageFailed } from './components/LoadBoundary';
import DashboardLayout from './layouts/DashboardLayout';

// Lazy load pages for optimized bundle splitting
const HomePage = lazy(() => import('./pages/HomePage'));
const JobsPage = lazy(() => import('./pages/JobsPage'));
const JobDetailPage = lazy(() => import('./pages/JobDetailPage'));
const CompaniesPage = lazy(() => import('./pages/CompaniesPage'));
const CompanyDetailPage = lazy(() => import('./pages/CompanyDetailPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const MessagesPage = lazy(() => import('./pages/MessagesPage'));

const CandidateProfilePage = lazy(() => import('./pages/CandidateProfilePage'));
const CandidateCVPage = lazy(() => import('./pages/CandidateCVPage'));
const CandidateApplicationsPage = lazy(() => import('./pages/CandidateApplicationsPage'));
const CandidateSavedJobsPage = lazy(() => import('./pages/CandidateSavedJobsPage'));
const CandidateInterviewsPage = lazy(() => import('./pages/CandidateInterviewsPage'));
const CandidateInternshipPage = lazy(() => import('./pages/CandidateInternshipPage'));
const CandidateInvitationsPage = lazy(() => import('./pages/CandidateInvitationsPage'));

// Dùng chung cho doanh nghiệp, giảng viên và Khoa
const InternshipsPage = lazy(() => import('./pages/InternshipsPage'));
const InternshipDetailPage = lazy(() => import('./pages/InternshipDetailPage'));

const CompanyDashboardPage = lazy(() => import('./pages/CompanyDashboardPage'));
const CompanyApplicantsPage = lazy(() => import('./pages/CompanyApplicantsPage'));
const CompanyCandidateSearchPage = lazy(() => import('./pages/CompanyCandidateSearchPage'));
const CompanyInterviewsPage = lazy(() => import('./pages/CompanyInterviewsPage'));
const CompanyProfilePage = lazy(() => import('./pages/CompanyProfilePage'));

const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));
const AdminJobApprovalPage = lazy(() => import('./pages/AdminJobApprovalPage'));
const AdminUsersPage = lazy(() => import('./pages/AdminUsersPage'));
const AdminCategoriesPage = lazy(() => import('./pages/AdminCategoriesPage'));

function PageLoading() {
  return (
    <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Spin size="large" />
    </div>
  );
}

// Trang lỗi thì đầu trang vẫn còn; bấm sang trang khác là dùng tiếp được
function PageArea({ children }) {
  const { pathname } = useLocation();
  return (
    <LoadBoundary resetKey={pathname} fallback={<PageFailed />}>
      <Suspense fallback={<PageLoading />}>{children}</Suspense>
    </LoadBoundary>
  );
}

export default function App() {
  return (
    <ConfigProvider
      locale={viVN}
      theme={{
        // Khớp với biến CSS trong index.css
        token: {
          colorPrimary: '#1F6F5C',
          colorInfo: '#1F6F5C',
          colorLink: '#1F6F5C',
          colorSuccess: '#2E7D4F',
          colorWarning: '#C9A227',
          colorError: '#B4412F',
          // Dòng bảng và mục đang chọn: màu antd tự suy ra quá đậm, chữ phụ không đọc được
          controlItemBgActive: '#E6F0EC',
          controlItemBgActiveHover: '#DCEAE4',
          colorText: '#1C2B27',
          colorTextSecondary: '#4E5E59',
          colorTextTertiary: '#7D8B86',
          colorBorder: '#DDE3DE',
          colorBorderSecondary: '#EAEEEA',
          colorBgLayout: '#F6F7F4',
          borderRadius: 8,
          borderRadiusSM: 6,
          borderRadiusLG: 12,
          controlHeight: 38,
          fontSize: 14,
          fontFamily: "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', sans-serif"
        },
        components: {
          Button: { fontWeight: 600, primaryShadow: 'none', defaultShadow: 'none' },
          Card: { boxShadowTertiary: 'none' },
          Typography: { titleMarginBottom: 0 }
        }
      }}
    >
      <AuthProvider>
        <RealtimeProvider>
        <BrowserRouter>
          <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
            <Navbar />
            <main style={{ flex: 1 }}>
              <PageArea>
                <Routes>
                  {/* Public Routes */}
                  <Route path="/" element={<HomePage />} />
                  <Route path="/jobs" element={<JobsPage />} />
                  <Route path="/jobs/:id" element={<JobDetailPage />} />
                  <Route path="/companies" element={<CompaniesPage />} />
                  <Route path="/companies/:id" element={<CompanyDetailPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />

                  {/* Candidate Protected Routes */}
                  <Route
                    path="/candidate/profile"
                    element={
                      <ProtectedRoute allowedRoles={['candidate']}>
                        <CandidateProfilePage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/candidate/cvs"
                    element={
                      <ProtectedRoute allowedRoles={['candidate']}>
                        <CandidateCVPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/candidate/applications"
                    element={
                      <ProtectedRoute allowedRoles={['candidate']}>
                        <CandidateApplicationsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/candidate/saved"
                    element={
                      <ProtectedRoute allowedRoles={['candidate']}>
                        <CandidateSavedJobsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/candidate/interviews"
                    element={
                      <ProtectedRoute allowedRoles={['candidate']}>
                        <CandidateInterviewsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/candidate/internship"
                    element={
                      <ProtectedRoute allowedRoles={['candidate']}>
                        <CandidateInternshipPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/candidate/invitations"
                    element={
                      <ProtectedRoute allowedRoles={['candidate']}>
                        <CandidateInvitationsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/candidate/messages"
                    element={
                      <ProtectedRoute allowedRoles={['candidate']}>
                        <MessagesPage />
                      </ProtectedRoute>
                    }
                  />

                  {/* Doanh nghiệp: chung một khung dashboard, kiểm quyền một lần ở route cha */}
                  <Route
                    element={
                      <ProtectedRoute allowedRoles={['company']}>
                        <DashboardLayout area="company" />
                      </ProtectedRoute>
                    }
                  >
                    <Route path="/company/dashboard" element={<CompanyDashboardPage />} />
                    <Route path="/company/applicants" element={<CompanyApplicantsPage />} />
                    <Route path="/company/candidates" element={<CompanyCandidateSearchPage />} />
                    <Route path="/company/interviews" element={<CompanyInterviewsPage />} />
                    <Route path="/company/internships" element={<InternshipsPage />} />
                    <Route path="/company/internships/:id" element={<InternshipDetailPage />} />
                    <Route path="/company/messages" element={<MessagesPage />} />
                    <Route path="/company/profile" element={<CompanyProfilePage />} />
                  </Route>

                  {/* Giảng viên hướng dẫn */}
                  <Route
                    element={
                      <ProtectedRoute allowedRoles={['lecturer']}>
                        <DashboardLayout area="lecturer" />
                      </ProtectedRoute>
                    }
                  >
                    <Route path="/lecturer/internships" element={<InternshipsPage />} />
                    <Route path="/lecturer/internships/:id" element={<InternshipDetailPage />} />
                  </Route>

                  {/* Quản trị */}
                  <Route
                    element={
                      <ProtectedRoute allowedRoles={['admin']}>
                        <DashboardLayout area="admin" />
                      </ProtectedRoute>
                    }
                  >
                    <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
                    <Route path="/admin/jobs" element={<AdminJobApprovalPage />} />
                    <Route path="/admin/internships" element={<InternshipsPage />} />
                    <Route path="/admin/internships/:id" element={<InternshipDetailPage />} />
                    <Route path="/admin/users" element={<AdminUsersPage />} />
                    <Route path="/admin/categories" element={<AdminCategoriesPage />} />
                  </Route>

                  {/* Real 404 Fallback */}
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </PageArea>
            </main>
            <Footer />
            <ChatbotWidget />
          </div>
        </BrowserRouter>
        </RealtimeProvider>
      </AuthProvider>
    </ConfigProvider>
  );
}
