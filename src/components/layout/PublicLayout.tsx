import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ChevronDown, Menu, Moon, Search, Sun, X } from 'lucide-react';
import { APP_CONFIG } from '../../config/appConfig';
import { usePortal } from '../../context/PortalContext';
import { SchoolLogoMark } from '../common/SchoolLogoMark';
import {
  FloatingWhatsAppButton,
  getActiveSocialLinks,
  getActiveWhatsappContact,
  SocialMediaIconBar,
} from '../common/SocialMediaLinks';

interface PublicLayoutProps {
  children: React.ReactNode;
}

const BULETIN_LINKS = [
  { to: '/buletin', label: 'Buletin Utama' },
  { to: '/berita', label: 'Berita Sekolah' },
  { to: '/kegiatan', label: 'Kegiatan' },
  { to: '/prestasi', label: 'Prestasi' },
  { to: '/pengumuman', label: 'Pengumuman' },
  { to: '/galeri', label: 'Galeri & Majalah' },
];

const BKK_LINKS = [
  { to: '/bkk', label: 'Portal BKK' },
  { to: '/lowongan', label: 'Lowongan Kerja' },
];

const PROFIL_LINKS = [
  { to: '/profil-sekolah', label: 'Profil Sekolah' },
  { to: '/kontak', label: 'Kontak' },
];

export function PublicLayout({ children }: PublicLayoutProps) {
  const { schoolSettings, session, darkMode, toggleDarkMode } = usePortal();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearchOpen(false);
    navigate(`/berita?q=${encodeURIComponent(q)}`);
  };

  const hasAnyTopbarSocial =
    getActiveSocialLinks(schoolSettings.socialMedia).length > 0 ||
    Boolean(getActiveWhatsappContact(schoolSettings.socialMedia));

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-slate-950 text-[#0F172A] dark:text-slate-100">
      {hasAnyTopbarSocial && (
        <div className="bg-[#0F294A] text-slate-200 border-b border-white/10 no-print">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-9 flex items-center justify-between gap-4 text-xs">
            <div className="hidden sm:flex items-center gap-3 text-slate-300 truncate">
              {schoolSettings.email && <span className="truncate">{schoolSettings.email}</span>}
              {schoolSettings.email && schoolSettings.telepon && <span aria-hidden="true">·</span>}
              {schoolSettings.telepon && <span className="whitespace-nowrap">{schoolSettings.telepon}</span>}
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <span className="text-[11px] text-slate-300 hidden md:inline">Kanal Resmi:</span>
              <SocialMediaIconBar
                socialMedia={schoolSettings.socialMedia}
                variant="topbar"
                includeWhatsapp
              />
            </div>
          </div>
        </div>
      )}

      {/* Top Bar Contract: 3 zones with full 3-line brand beside logo */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 min-h-[76px] py-2.5 flex items-center justify-between gap-4 lg:gap-6">
          <Link
            to="/"
            className="flex items-center gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-md min-w-0 flex-1 lg:flex-initial lg:max-w-[540px]"
          >
            <SchoolLogoMark
              logoUrl={schoolSettings.logoUrl}
              schoolName={schoolSettings.namaSekolah}
              accentColor={schoolSettings.warnaIdentitas}
              size="lg"
            />
            <div className="min-w-0 flex flex-col justify-center space-y-0.5">
              <span className="block font-display font-bold text-sm sm:text-base tracking-tight text-[#0F294A] dark:text-white leading-tight break-words">
                {schoolSettings.namaSekolah}
              </span>
              {schoolSettings.headline && (
                <span className="block text-[11px] sm:text-xs font-semibold text-[#1E3A8A] dark:text-blue-300 leading-snug break-words">
                  {schoolSettings.headline}
                </span>
              )}
              {schoolSettings.tagline && (
                <span className="block text-[10px] sm:text-[11px] font-normal text-slate-500 dark:text-slate-400 leading-snug break-words">
                  {schoolSettings.tagline}
                </span>
              )}
            </div>
          </Link>

          {/* Zone 2: 5 concise single-line nav items with clean dropdowns for all 12 menus */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 py-1 hover:text-[#0F294A] dark:hover:text-white transition-colors ${
                  isActive ? 'text-[#0F294A] dark:text-white font-semibold border-b-2 border-[#0F294A] dark:border-blue-400' : ''
                }`
              }
            >
              Beranda
            </NavLink>

            {/* Buletin Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenMenu('buletin')}
              onMouseLeave={() => setOpenMenu(null)}
            >
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'buletin' ? null : 'buletin')}
                className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1 hover:text-[#0F294A] dark:hover:text-white transition-colors"
              >
                Buletin <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {openMenu === 'buletin' && (
                <div className="absolute left-0 top-full pt-2 w-52 z-50">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg py-1.5">
                    {BULETIN_LINKS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => setOpenMenu(null)}
                        className="block px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* BKK Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenMenu('bkk')}
              onMouseLeave={() => setOpenMenu(null)}
            >
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'bkk' ? null : 'bkk')}
                className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1 hover:text-[#15803D] dark:hover:text-emerald-400 transition-colors"
              >
                BKK <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {openMenu === 'bkk' && (
                <div className="absolute left-0 top-full pt-2 w-48 z-50">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg py-1.5">
                    {BKK_LINKS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => setOpenMenu(null)}
                        className="block px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <NavLink
              to="/alumni"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 py-1 hover:text-[#0F294A] dark:hover:text-white transition-colors ${
                  isActive ? 'text-[#0F294A] dark:text-white font-semibold border-b-2 border-[#0F294A] dark:border-blue-400' : ''
                }`
              }
            >
              Alumni
            </NavLink>

            {/* Profil & Kontak Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenMenu('profil')}
              onMouseLeave={() => setOpenMenu(null)}
            >
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'profil' ? null : 'profil')}
                className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 py-1 hover:text-[#0F294A] dark:hover:text-white transition-colors"
              >
                Profil <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {openMenu === 'profil' && (
                <div className="absolute left-0 top-full pt-2 w-48 z-50">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg py-1.5">
                    {PROFIL_LINKS.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => setOpenMenu(null)}
                        className="block px-4 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </nav>

          {/* Zone 3: 1 primary CTA + utility icon triggers */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Pencarian global"
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Ubah tema gelap/terang"
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <Link
              to={session ? '/dashboard' : '/login'}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
              style={{ backgroundColor: schoolSettings.warnaIdentitas || '#0F294A' }}
            >
              {session ? 'Buka Dashboard' : 'Masuk Portal'}
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer covering all 12 menus */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-4 space-y-3 max-h-[75vh] overflow-y-auto">
            <div className="grid grid-cols-2 gap-2 text-sm">
              {[
                { to: '/', label: 'Beranda' },
                ...BULETIN_LINKS,
                ...BKK_LINKS,
                { to: '/alumni', label: 'Alumni' },
                ...PROFIL_LINKS,
              ].map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="px-3 py-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                >
                  {item.label}
                </Link>
              ))}
            </div>
            <Link
              to={session ? '/dashboard' : '/login'}
              onClick={() => setMobileOpen(false)}
              className="block w-full text-center px-4 py-2.5 rounded-lg text-sm font-semibold text-white"
              style={{ backgroundColor: schoolSettings.warnaIdentitas || '#0F294A' }}
            >
              {session ? 'Buka Dashboard' : 'Masuk Portal'}
            </Link>
          </div>
        )}
      </header>

      {/* Global Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-5 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Cari Berita, Lowongan, atau Kegiatan</h3>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleGlobalSearch} className="flex gap-2">
              <input
                type="text"
                autoFocus
                value={searchQuery ?? ''}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ketik kata kunci berita atau topik..."
                className="flex-1 px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                className="px-4 py-2 text-sm font-semibold text-white rounded-lg bg-[#0F294A] hover:bg-[#163a66]"
              >
                Cari
              </button>
            </form>
            <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  navigate('/lowongan');
                }}
                className="hover:text-[#15803D] underline"
              >
                Cari di Lowongan Kerja BKK
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  navigate('/pengumuman');
                }}
                className="hover:text-[#0F294A] underline"
              >
                Lihat Pengumuman Resmi
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1">{children}</main>

      {/* Complete Institutional Footer */}
      <footer className="bg-[#0F294A] text-slate-200 border-t border-slate-800 no-print mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 space-y-3">
            <div className="flex items-center gap-3">
              <SchoolLogoMark
                logoUrl={schoolSettings.logoUrl}
                schoolName={schoolSettings.namaSekolah}
                accentColor="#1E40AF"
                size="md"
              />
              <div>
                <h3 className="font-display font-bold text-lg text-white">{schoolSettings.namaSekolah}</h3>
                {schoolSettings.headline && (
                  <p className="text-xs font-semibold text-blue-200 mt-0.5">{schoolSettings.headline}</p>
                )}
                {schoolSettings.tagline && (
                  <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">{schoolSettings.tagline}</p>
                )}
                {schoolSettings.npsn && (
                  <p className="text-[11px] text-slate-400 mt-1">NPSN: {schoolSettings.npsn}</p>
                )}
              </div>
            </div>
            {(schoolSettings.alamat || schoolSettings.email || schoolSettings.telepon) && (
              <div className="text-xs text-slate-300 space-y-1 pt-2">
                {schoolSettings.alamat && <p>{schoolSettings.alamat}</p>}
                {(schoolSettings.email || schoolSettings.telepon) && (
                  <p>
                    {[
                      schoolSettings.email ? `Email: ${schoolSettings.email}` : '',
                      schoolSettings.telepon ? `Telp: ${schoolSettings.telepon}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
              </div>
            )}
            {hasAnyTopbarSocial && (
              <div className="pt-3 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  Media Sosial Resmi
                </p>
                <SocialMediaIconBar
                  socialMedia={schoolSettings.socialMedia}
                  variant="footer"
                  includeWhatsapp
                />
              </div>
            )}
          </div>

          <div>
            <h4 className="font-semibold text-sm text-white mb-3">Buletin &amp; Informasi</h4>
            <ul className="space-y-2 text-sm text-slate-300">
              <li><Link to="/buletin" className="hover:text-white">Buletin Sekolah</Link></li>
              <li><Link to="/berita" className="hover:text-white">Berita Sekolah</Link></li>
              <li><Link to="/kegiatan" className="hover:text-white">Kegiatan Sekolah</Link></li>
              <li><Link to="/prestasi" className="hover:text-white">Prestasi Siswa &amp; Guru</Link></li>
              <li><Link to="/pengumuman" className="hover:text-white">Pengumuman Resmi</Link></li>
              <li><Link to="/galeri" className="hover:text-white">Galeri &amp; Majalah PDF</Link></li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-sm text-white mb-3">Karir &amp; Alumni</h4>
            <ul className="space-y-2 text-sm text-slate-300">
              <li><Link to="/bkk" className="hover:text-white">Bursa Kerja Khusus (BKK)</Link></li>
              <li><Link to="/lowongan" className="hover:text-white">Lowongan Kerja</Link></li>
              <li><Link to="/alumni" className="hover:text-white">Portal &amp; Registrasi Alumni</Link></li>
              <li><Link to="/profil-sekolah" className="hover:text-white">Profil &amp; Visi Misi</Link></li>
              <li><Link to="/kontak" className="hover:text-white">Kontak Sekolah</Link></li>
              <li><Link to="/login" className="hover:text-white">Login Admin &amp; Pengguna</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-300">
            <p>© {new Date().getFullYear()} {schoolSettings.namaSekolah}. Portal Informasi Sekolah Terpadu.</p>
            <p>
              Mode Aplikasi: {APP_CONFIG.APP_MODE === 'MOCK' ? 'Preview Simulasi Lokal (Data Demo)' : 'Produksi (Google Apps Script)'}
            </p>
          </div>
        </div>
      </footer>

      <FloatingWhatsAppButton socialMedia={schoolSettings.socialMedia} />
    </div>
  );
}
