/** A company logo that can be drawn on a page. Same-origin only: an image from another site blocks saving the page as a PDF. */
export const logoSrc = (logo: string | null | undefined): string | null =>
  !logo || /^https?:/.test(logo) ? null : logo.startsWith('/') ? logo : `/${logo}`;
