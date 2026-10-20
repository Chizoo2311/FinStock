// Pages a signed-out visitor may open. An expired session found on one of these is ended quietly:
// the visitor stays on the page, and the page is never remembered as the place to return to after
// signing in (that would send a fresh sign-in back to the landing or login page).
export const PUBLIC_PAGES = ['/', '/features', '/login', '/forgot-password', '/DoctorX', '/get-started'];

export const isPublicPage = (pathname = '') => {
  const path = String(pathname).split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  return PUBLIC_PAGES.includes(path);
};

// A safe in-app address to return to after sign-in, or null. Only system pages qualify.
export const returnToAfterSignIn = (value) => {
  const path = String(value || '');
  if (!path.startsWith('/') || path.startsWith('//') || isPublicPage(path)) return null;
  return path;
};
