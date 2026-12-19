import React, { Suspense, lazy } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DashboardLayout } from './components/layout/DashboardLayout';
import { PublicLayout } from './components/layout/PublicLayout';
import { PortalProvider, usePortal } from './context/PortalContext';
import {
  AnnouncementsPage,
  ArticleDetailPage,
  ArticleListPage,
  GalleryPage,
} from './pages/public/BulletinPages';
import { HomePage } from './pages/public/HomePage';
import { DashboardSectionKey, hasSectionAccess } from './utils/security';

const LoginPage = lazy(() => import('./pages/auth/LoginPage').then((m) => ({ default: m.LoginPage })));
const SchoolProfilePage = lazy(() => import('./pages/public/SchoolProfilePages').then((m) => ({ default: m.SchoolProfilePage })));
const ContactPage = lazy(() => import('./pages/public/SchoolProfilePages').then((m) => ({ default: m.ContactPage })));
const BkkPublicOverviewPage = lazy(() => import('./pages/public/BkkPublicPages').then((m) => ({ default: m.BkkPublicOverviewPage })));
const JobListingsPage = lazy(() => import('./pages/public/BkkPublicPages').then((m) => ({ default: m.JobListingsPage })));
const JobDetailPage = lazy(() => import('./pages/public/BkkPublicPages').then((m) => ({ default: m.JobDetailPage })));
const AlumniPublicPage = lazy(() => import('./pages/public/AlumniPublicPage').then((m) => ({ default: m.AlumniPublicPage })));

const DashboardOverviewPage = lazy(() => import('./pages/dashboard/DashboardOverviewPage').then((m) => ({ default: m.DashboardOverviewPage })));
const BulletinOverviewPage = lazy(() => import('./pages/dashboard/BulletinDashboardPages').then((m) => ({ default: m.BulletinOverviewPage })));
const ArticlesManagerPage = lazy(() => import('./pages/dashboard/BulletinDashboardPages').then((m) => ({ default: m.ArticlesManagerPage })));
const CategoriesManagerPage = lazy(() => import('./pages/dashboard/BulletinDashboardPages').then((m) => ({ default: m.CategoriesManagerPage })));
const AnnouncementsManagerPage = lazy(() => import('./pages/dashboard/BulletinDashboardPages').then((m) => ({ default: m.AnnouncementsManagerPage })));
const GalleriesManagerPage = lazy(() => import('./pages/dashboard/BulletinDashboardPages').then((m) => ({ default: m.GalleriesManagerPage })));

const BkkOverviewPage = lazy(() => import('./pages/dashboard/BkkDashboardPages').then((m) => ({ default: m.BkkOverviewPage })));
const CompaniesManagerPage = lazy(() => import('./pages/dashboard/BkkDashboardPages').then((m) => ({ default: m.CompaniesManagerPage })));
const JobsManagerPage = lazy(() => import('./pages/dashboard/BkkDashboardPages').then((m) => ({ default: m.JobsManagerPage })));
const ApplicationsManagerPage = lazy(() => import('./pages/dashboard/BkkDashboardPages').then((m) => ({ default: m.ApplicationsManagerPage })));

const AlumniSelfPortalPage = lazy(() => import('./pages/dashboard/AlumniDashboardPages').then((m) => ({ default: m.AlumniSelfPortalPage })));
const AlumniAdminDataPage = lazy(() => import('./pages/dashboard/AlumniDashboardPages').then((m) => ({ default: m.AlumniAdminDataPage })));
const TracerStudyManagerPage = lazy(() => import('./pages/dashboard/AlumniDashboardPages').then((m) => ({ default: m.TracerStudyManagerPage })));
const ReportsAnalyticsPage = lazy(() => import('./pages/dashboard/ReportsAnalyticsPage').then((m) => ({ default: m.ReportsAnalyticsPage })));

const UsersManagerPage = lazy(() => import('./pages/dashboard/SystemAdminPages').then((m) => ({ default: m.UsersManagerPage })));
const SchoolSettingsPage = lazy(() => import('./pages/dashboard/SystemAdminPages').then((m) => ({ default: m.SchoolSettingsPage })));
const BackupRestorePage = lazy(() => import('./pages/dashboard/SystemAdminPages').then((m) => ({ default: m.BackupRestorePage })));
const ActivityLogsPage = lazy(() => import('./pages/dashboard/SystemAdminPages').then((m) => ({ default: m.ActivityLogsPage })));

function RouteFallback() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-4">
      <div className="h-8 w-56 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-36 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        ))}
      </div>
    </div>
  );
}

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
    <Suspense fallback={<RouteFallback />}>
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
    </Suspense>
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
