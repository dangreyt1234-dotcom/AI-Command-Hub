import { NextResponse, type NextRequest } from 'next/server';

// HeyCatch short links: /a, /b, /3 … redirect to the homepage with campaign tags.
export function proxy(request: NextRequest) {
  const slug = request.nextUrl.pathname.slice(1);
  if (/^[a-z0-9]$/i.test(slug)) {
    const url = request.nextUrl.clone();
    url.pathname = '/';
    url.search = `?utm_source=heycatch&utm_campaign=${slug}`;
    return NextResponse.redirect(url, 302);
  }
  return NextResponse.next();
}

export const config = { matcher: ['/:slug([a-zA-Z0-9])'] };
