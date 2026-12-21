interface ReqLike {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
}

interface ResLike {
  status: (code: number) => ResLike;
  setHeader: (name: string, value: string) => void;
  send: (body: unknown) => void;
  end: (body?: unknown) => void;
}

const ALLOWED_PUBLIC_FUNCTIONS = new Set<string>([
  'getSchoolSettings',
  'getDashboardSnapshot',
  'getArticles',
  'getCategories',
  'getTags',
  'getAnnouncements',
  'getGalleries',
  'getJobVacancies',
  'getCareerEvents',
  'getRecruitmentSchedules',
  'getJobCategories',
  'getTracerStatistics',
]);

function getQueryParam(req: ReqLike, key: string): string {
  const val = req.query?.[key];
  if (Array.isArray(val)) return String(val[0] || '').trim();
  if (val !== undefined && val !== null && String(val).trim() !== '') {
    return String(val).trim();
  }
  if (req.url) {
    try {
      const u = new URL(req.url, 'https://localhost');
      return String(u.searchParams.get(key) || '').trim();
    } catch {
      return '';
    }
  }
  return '';
}

function buildPublicArgs(fn: string, req: ReqLike): unknown[] | null {
  switch (fn) {
    case 'getSchoolSettings':
    case 'getCategories':
    case 'getTags':
    case 'getCareerEvents':
    case 'getRecruitmentSchedules':
    case 'getJobCategories':
      return [];
    case 'getDashboardSnapshot':
      // Selalu anonim (token kosong) agar tidak pernah mencampur data privat ke CDN cache
      return [''];
    case 'getArticles':
    case 'getAnnouncements':
    case 'getGalleries':
    case 'getJobVacancies':
      // Selalu publicOnly = true
      return ['', true];
    case 'getTracerStatistics': {
      const rawFilters = getQueryParam(req, 'filters');
      if (!rawFilters) return ['', {}];
      try {
        const parsed = JSON.parse(rawFilters);
        return ['', parsed && typeof parsed === 'object' ? parsed : {}];
      } catch {
        return ['', {}];
      }
    }
    default:
      return null;
  }
}

export default async function handler(req: ReqLike, res: ResLike) {
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).send({ success: false, error: 'Method not allowed' });
  }

  const fn = getQueryParam(req, 'fn');
  if (!fn || !ALLOWED_PUBLIC_FUNCTIONS.has(fn)) {
    return res.status(400).send({ success: false, error: 'Unsupported public function' });
  }

  const args = buildPublicArgs(fn, req);
  if (!args) {
    return res.status(400).send({ success: false, error: 'Invalid arguments' });
  }

  const gasUrl = (process.env.GAS_API_URL || process.env.VITE_GAS_API_URL || '').trim();
  if (!gasUrl || !/^https?:\/\//i.test(gasUrl)) {
    return res.status(503).send({ success: false, error: 'GAS_API_URL is not configured on server.' });
  }

  const cacheBypass = Boolean(getQueryParam(req, 'cb'));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const upstream = await fetch(gasUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({ fn, args }),
      redirect: 'follow',
      signal: controller.signal,
    });

    if (!upstream.ok) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(502).send({
        success: false,
        error: `Upstream GAS HTTP ${upstream.status}`,
      });
    }

    const data = await upstream.json();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (data && data.success && !cacheBypass) {
      // Cache di Edge CDN Vercel selama 60 detik + sajikan stale hingga 10 menit sambil refresh di latar belakang
      res.setHeader(
        'Cache-Control',
        'public, max-age=15, s-maxage=60, stale-while-revalidate=600'
      );
    } else {
      res.setHeader('Cache-Control', 'no-store');
    }

    return res.status(200).send(data);
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store');
    const message = (err as Error)?.name === 'AbortError'
      ? 'Upstream GAS request timed out.'
      : (err as Error)?.message || 'Failed to reach GAS backend.';
    return res.status(504).send({ success: false, error: message });
  } finally {
    clearTimeout(timeout);
  }
}
