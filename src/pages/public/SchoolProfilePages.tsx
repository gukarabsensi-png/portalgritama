import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Building2, Globe, Mail, MapPin, Phone, Send } from 'lucide-react';
import { SafeImage } from '../../components/common/SafeImage';
import { SchoolLogoMark } from '../../components/common/SchoolLogoMark';
import {
  getActiveSocialLinks,
  getActiveWhatsappContact,
  SocialMediaIconBar,
} from '../../components/common/SocialMediaLinks';
import { GENERATED_MEDIA_PATHS } from '../../config/appConfig';
import { usePortal } from '../../context/PortalContext';

export function SchoolProfilePage() {
  const { schoolSettings } = usePortal();
  const majors = schoolSettings.kompetensiJurusan || [];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-10">
      <nav className="text-xs text-slate-500 flex items-center gap-2">
        <Link to="/" className="hover:text-[#0F294A]">Beranda</Link>
        <span>/</span>
        <span className="text-slate-900 dark:text-white font-medium">Profil Sekolah</span>
      </nav>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="aspect-[16/5] bg-slate-100 dark:bg-slate-950 border-b border-slate-100 dark:border-slate-800">
          <SafeImage
            src={schoolSettings.bannerUrl || GENERATED_MEDIA_PATHS.heroCampus}
            alt={`Banner ${schoolSettings.namaSekolah}`}
            fallbackTitle={schoolSettings.namaSekolah}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="p-6 sm:p-10 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-slate-100 dark:border-slate-800">
            <SchoolLogoMark
              logoUrl={schoolSettings.logoUrl}
              schoolName={schoolSettings.namaSekolah}
              accentColor={schoolSettings.warnaIdentitas}
              size="lg"
            />
            <div>
              {schoolSettings.npsn && (
                <p className="text-xs font-mono text-slate-500">NPSN: {schoolSettings.npsn}</p>
              )}
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0F294A] dark:text-white">
                {schoolSettings.namaSekolah}
              </h1>
              {schoolSettings.headline && (
                <p className="text-sm sm:text-base font-semibold text-[#1E3A8A] dark:text-blue-300 mt-1">
                  {schoolSettings.headline}
                </p>
              )}
              {schoolSettings.tagline && (
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">{schoolSettings.tagline}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-3">
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">Visi Sekolah</h2>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{schoolSettings.visi}</p>
            </div>

            <div className="space-y-3">
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">Misi Sekolah</h2>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300 list-disc pl-5">
                {schoolSettings.misi.map((m, i) => (
                  <li key={i} className="leading-relaxed">{m}</li>
                ))}
              </ul>
            </div>
          </div>

          {majors.length > 0 && (
            <div className="pt-6 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">Kompetensi Jurusan</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {majors.map((jurusan) => (
                  <div
                    key={jurusan}
                    className="px-3.5 py-2.5 rounded-lg bg-[#EFF6FF] dark:bg-slate-800/70 border border-blue-100 dark:border-slate-700 text-xs font-semibold text-[#0F294A] dark:text-slate-100"
                  >
                    {jurusan}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-6 border-t border-slate-100 dark:border-slate-800">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50">
              <p className="text-xs text-slate-500">Kepala Sekolah</p>
              <p className="font-semibold text-sm text-slate-900 dark:text-white mt-1">
                {schoolSettings.kepalaSekolah || '-'}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50">
              <p className="text-xs text-slate-500">Waka Hubinmas</p>
              <p className="font-semibold text-sm text-slate-900 dark:text-white mt-1">
                {schoolSettings.wakaHubinmas || '-'}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50">
              <p className="text-xs text-slate-500">Kepala BKK</p>
              <p className="font-semibold text-sm text-slate-900 dark:text-white mt-1">
                {schoolSettings.kepalaBkk || '-'}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50">
              <p className="text-xs text-slate-500">Pengelola Buletin</p>
              <p className="font-semibold text-sm text-slate-900 dark:text-white mt-1">
                {schoolSettings.pengelolaBuletin || '-'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { schoolSettings, showToast } = usePortal();
  const [form, setForm] = useState({ nama: '', email: '', tujuan: 'Informasi Umum & Buletin', pesan: '' });
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSent(true);
    showToast('Pesan Anda telah dicatat oleh petugas layanan informasi.', 'success');
    setForm({ nama: '', email: '', tujuan: 'Informasi Umum & Buletin', pesan: '' });
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <nav className="text-xs text-slate-500 flex items-center gap-2">
        <Link to="/" className="hover:text-[#0F294A]">Beranda</Link>
        <span>/</span>
        <span className="text-slate-900 dark:text-white font-medium">Kontak</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold text-[#0F294A] dark:text-white">
              Hubungi {schoolSettings.namaSekolah}
            </h1>
            {schoolSettings.headline && (
              <p className="text-xs sm:text-sm font-semibold text-[#1E3A8A] dark:text-blue-300">
                {schoolSettings.headline}
              </p>
            )}
            {schoolSettings.tagline && (
              <p className="text-xs text-slate-600 dark:text-slate-300">{schoolSettings.tagline}</p>
            )}
          </div>
          <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300">
            {schoolSettings.alamat && (
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[#2563EB] mt-1 shrink-0" />
                <p>{schoolSettings.alamat}</p>
              </div>
            )}
            {schoolSettings.telepon && (
              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-[#2563EB] shrink-0" />
                <p>{schoolSettings.telepon}</p>
              </div>
            )}
            {schoolSettings.email && (
              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-[#2563EB] shrink-0" />
                <p>{schoolSettings.email}</p>
              </div>
            )}
            {schoolSettings.website && (
              <div className="flex items-center gap-3">
                <Globe className="w-4 h-4 text-[#2563EB] shrink-0" />
                <p>{schoolSettings.website}</p>
              </div>
            )}
            {(schoolSettings.bkkContactEmail || schoolSettings.bkkContactWhatsapp) && (
              <div className="flex items-start gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <Building2 className="w-4 h-4 text-[#15803D] mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">Layanan Kemitraan BKK</p>
                  <p className="text-xs text-slate-500">
                    {[
                      schoolSettings.bkkContactEmail ? `Email: ${schoolSettings.bkkContactEmail}` : '',
                      schoolSettings.bkkContactWhatsapp ? `WhatsApp: ${schoolSettings.bkkContactWhatsapp}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>
            )}
            {(getActiveSocialLinks(schoolSettings.socialMedia).length > 0 ||
              Boolean(getActiveWhatsappContact(schoolSettings.socialMedia))) && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Media Sosial &amp; WhatsApp Resmi
                </p>
                <SocialMediaIconBar
                  socialMedia={schoolSettings.socialMedia}
                  variant="card"
                  includeWhatsapp
                />
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">Kirim Pesan atau Pertanyaan</h2>
          {sent && (
            <p className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800">
              Terima kasih, pesan Anda telah diterima.
            </p>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={form.nama ?? ''}
                  onChange={(e) => setForm({ ...form, nama: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={form.email ?? ''}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tujuan Layanan</label>
              <select
                value={form.tujuan || 'Informasi Umum & Buletin'}
                onChange={(e) => setForm({ ...form, tujuan: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option>Informasi Umum &amp; Buletin</option>
                <option>Kemitraan Industri &amp; Lowongan BKK</option>
                <option>Verifikasi Akun &amp; Tracer Study Alumni</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Pesan *</label>
              <textarea
                rows={4}
                required
                value={form.pesan ?? ''}
                onChange={(e) => setForm({ ...form, pesan: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#0F294A] hover:bg-[#173a67]"
            >
              <Send className="w-4 h-4" />
              Kirim Pesan
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
