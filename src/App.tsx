import React from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { PublicLayout } from './components/layout/PublicLayout';
import { PortalProvider, usePortal } from './context/PortalContext';
import { LoginPage } from './pages/auth/LoginPage';
import {
  AlumniAdminDataPage,
  AlumniSelfPortalPage,
  TracerStudyManagerPage,
} from './pages/dashboard/AlumniDashboardPages';
import {
  ApplicationsManagerPage,
  BkkOverviewPage,
  CompaniesManagerPage,
  JobsManagerPage,
} from './pages/dashboard/BkkDashboardPages';
import {
  AnnouncementsManagerPage,
  ArticlesManagerPage,
  BulletinOverviewPage,
  CategoriesManagerPage,
  GalleriesManagerPage,
} from './pages/dashboard/BulletinDashboardPages';
import { DashboardOverviewPage } from './pages/dashboard/DashboardOverviewPage';
import { ReportsAnalyticsPage } from './pages/dashboard/ReportsAnalyticsPage';
import {
  ActivityLogsPage,
  BackupRestorePage,
  SchoolSettingsPage,
  UsersManagerPage,
} from './pages/dashboard/SystemAdminPages';
import { AlumniPublicPage } from './pages/public/AlumniPublicPage';
import { BkkPublicOverviewPage, JobDetailPage, JobListingsPage } from './pages/public/BkkPublicPages';
import {
  AnnouncementsPage,
  ArticleDetailPage,
  ArticleListPage,
  GalleryPage,
} from './pages/public/BulletinPages';
import { HomePage } from './pages/public/HomePage';
import { ContactPage, SchoolProfilePage } from './pages/public/SchoolProfilePages';
import { DashboardSectionKey, hasSectionAccess } from './utils/security';

function ProtectedDashboardRoute({
  section,
  children,
}: {
  section: DashboardSectionKey;
  children: React.ReactNode;
}) {
  const { session, authReady } = usePortal();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Memuat sesi portal...
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  if (!hasSectionAccess(session.user.role, section)) {
    return (
      <DashboardLayout>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">Akses Dibatasi (RBAC)</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Peran akun Anda tidak memiliki izin untuk membuka halaman ini.
          </p>
        </div>
      </DashboardLayout>
    );
  }

  return <DashboardLayout>{children}</DashboardLayout>;
}

function AppRoutes() {
  return (
    <Routes>
      {/* 12 Public Routes */}
      <Route path="/" element={<PublicLayout><HomePage /></PublicLayout>} />
      <Route path="/buletin" element={<PublicLayout><ArticleListPage pageTitle="Buletin Sekolah" /></PublicLayout>} />
      <Route path="/berita" element={<PublicLayout><ArticleListPage pageTitle="Berita Sekolah" /></PublicLayout>} />
      <Route path="/berita/:slug" element={<PublicLayout><ArticleDetailPage /></PublicLayout>} />
      <Route path="/kegiatan" element={<PublicLayout><ArticleListPage pageTitle="Kegiatan Sekolah" fixedType="Kegiatan" /></PublicLayout>} />
      <Route path="/prestasi" element={<PublicLayout><ArticleListPage pageTitle="Prestasi Siswa & Guru" fixedType="PRESTASI_ALL" /></PublicLayout>} />
      <Route path="/pengumuman" element={<PublicLayout><AnnouncementsPage /></PublicLayout>} />
      <Route path="/galeri" element={<PublicLayout><GalleryPage /></PublicLayout>} />
      <Route path="/bkk" element={<PublicLayout><BkkPublicOverviewPage /></PublicLayout>} />
      <Route path="/lowongan" element={<PublicLayout><JobListingsPage /></PublicLayout>} />
      <Route path="/lowongan/:id" element={<PublicLayout><JobDetailPage /></PublicLayout>} />
      <Route path="/alumni" element={<PublicLayout><AlumniPublicPage /></PublicLayout>} />
      <Route path="/profil-sekolah" element={<PublicLayout><SchoolProfilePage /></PublicLayout>} />
      <Route path="/kontak" element={<PublicLayout><ContactPage /></PublicLayout>} />

      {/* Unified Login */}
      <Route path="/login" element={<PublicLayout><LoginPage /></PublicLayout>} />

      {/* 18 RBAC-Protected Dashboard Routes */}
      <Route
        path="/dashboard"
        element={<ProtectedDashboardRoute section="overview"><DashboardOverviewPage /></ProtectedDashboardRoute>}
      />
      <Route
        path="/dashboard/buletin"
        element={<ProtectedDashboardRoute section="bulletin_overview"><BulletinOverviewPage /></ProtectedDashboardRoute>}
      />
      <Route
        path="/dashboard/berita"
        element={<ProtectedDashboardRoute section="articles"><ArticlesManagerPage /></ProtectedDashboardRoute>}
      />
      <Route
        path="/dashboard/kategori"
        element={<ProtectedDashboardRoute section="categories"><CategoriesManagerPage /></ProtectedDashboardRoute>}
      />
      <Route
        path="/dashboard/pengumuman"
        element={<ProtectedDashboardRoute section="announcements"><AnnouncementsManagerPage /></ProtectedDashboardRoute>}
      />
      <Route
        path="/dashboard/galeri"
        element={<ProtectedDashboardRoute section="galleries"><GalleriesManagerPage /></ProtectedDashboardRoute>}
      />
      <Route
        path="/dashboard/bkk"
        element={<ProtectedDashboardRoute section="bkk_overview"><BkkOverviewPage /></ProtectedDashboardRoute>}
      />
      <Route
        path="/dashboard/perusahaan"
        element={<ProtectedDashboardRoute section="companies"><CompaniesManagerPage /></ProtectedDashboardRoute>}
      />
      <Route
        path="/dashboard/lowongan"
        element={<ProtectedDashboardRoute section="jobs"><JobsManagerPage /></ProtectedDashboardRoute>}
      />
      <Route
        path="/dashboard/lamaran"
        element={<ProtectedDashboardRoute section="applications"><ApplicationsManagerPage /></ProtectedDashboardRoute>}
      />
      <Route
        path="/dashboard/alumni-portal"
        element={<ProtectedDashboardRoute section="alumni_portal"><AlumniSelfPortalPage /></ProtectedDashboardRoute>}
      />
      <Route
        path="/dashboard/alumni"
        element={<ProtectedDashboardRoute section="alumni_data"><AlumniAdminDataPage /></ProtectedDashboardRoute>}
      />
      <Route
        path="/dashboard/tracer"
        element={<ProtectedDashboardRoute section="tracer_study"><TracerStudyManagerPage /></ProtectedDashboardRoute>}
      />
      <Route
        path="/dashboard/laporan"
        element={<ProtectedDashboardRoute section="reports"><ReportsAnalyticsPage /></ProtectedDashboardRoute>}
      />
      <Route
        path="/dashboard/pengguna"
        element={<ProtectedDashboardRoute section="users"><UsersManagerPage /></ProtectedDashboardRoute>}
      />
      <Route
        path="/dashboard/pengaturan"
        element={<ProtectedDashboardRoute section="settings"><SchoolSettingsPage /></ProtectedDashboardRoute>}
      />
      <Route
        path="/dashboard/backup"
        element={<ProtectedDashboardRoute section="backup"><BackupRestorePage /></ProtectedDashboardRoute>}
      />
      <Route
        path="/dashboard/log"
        element={<ProtectedDashboardRoute section="logs"><ActivityLogsPage /></ProtectedDashboardRoute>}
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <PortalProvider>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </PortalProvider>
  );
}
