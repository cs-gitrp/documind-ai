/** 2.1 cross-document compare: the page comparing documents a and b. */
export const compareHref = (a: string, b?: string) => `/compare?a=${a}${b ? `&b=${b}` : ''}`
