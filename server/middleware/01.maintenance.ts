export default defineEventHandler((event) => {
  const config = useRuntimeConfig(event);
  const rawMode = config.public.maintenanceMode as unknown;
  const isMaintenance = rawMode === true || String(rawMode).trim().toLowerCase() === 'true';

  if (!isMaintenance) {
    return;
  }

  const url = getRequestURL(event);

  // Blokir seluruh endpoint API saat maintenance mode aktif
  if (url.pathname.startsWith('/api/')) {
    setHeader(event, 'Retry-After', '3600');
    setHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate');
    throw createError({
      statusCode: 503,
      statusMessage: 'Service Unavailable: Sistem sedang dalam pemeliharaan',
    });
  }

  // Tetapkan status HTTP 503 pada respons halaman maintenance agar mesin pencari & monitoring akurat
  if (url.pathname === '/maintenance') {
    setResponseStatus(event, 503);
    setHeader(event, 'Retry-After', '3600');
    setHeader(event, 'Cache-Control', 'no-store, no-cache, must-revalidate');
  }
});
