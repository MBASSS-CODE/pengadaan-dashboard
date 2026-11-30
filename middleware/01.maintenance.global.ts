export default defineNuxtRouteMiddleware((to) => {
  const config = useRuntimeConfig();
  const rawMode = config.public.maintenanceMode as unknown;
  const isMaintenance = rawMode === true || String(rawMode).trim().toLowerCase() === 'true';

  if (isMaintenance) {
    if (to.path !== '/maintenance') {
      return navigateTo('/maintenance', { replace: true });
    }
    return;
  }

  // Jika mode maintenance tidak aktif, arahkan pengguna keluar dari halaman /maintenance
  if (to.path === '/maintenance') {
    const isLoggedIn = useCookie('is_logged_in');
    return navigateTo(isLoggedIn.value ? '/dashboard' : '/', { replace: true });
  }
});
