import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import * as jose from 'jose';
import { JWT_SECRET } from '@/lib/auth';
import db from '@/lib/db';

// Next.js 16 "proxy" (formerly middleware) runs on the Node.js runtime, so it can
// use the same secret as the API (no separate hard-coded fallback) and check the
// admin session row, not just the JWT signature. API routes still call getAdmin()
// themselves; this only decides which pages to redirect.
async function isValidAdminToken(token: string): Promise<boolean> {
  try {
    const { payload } = await jose.jwtVerify(token, JWT_SECRET);
    if (payload.role !== 'admin' || typeof payload.session_id !== 'string') return false;
    return Boolean(db.prepare('SELECT 1 FROM admin_sessions WHERE id = ?').get(payload.session_id));
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get('admin_session')?.value;

  const isProtected = pathname === '/' || pathname.startsWith('/admin');
  const isLoginPage = pathname === '/login';

  if (isProtected) {
    if (!token || !(await isValidAdminToken(token))) {
      const response = NextResponse.redirect(new URL('/login', request.url));
      response.cookies.delete('admin_session');
      return response;
    }
    return NextResponse.next();
  }

  if (isLoginPage && token && (await isValidAdminToken(token))) {
    return NextResponse.redirect(new URL('/admin', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/', '/admin', '/admin/:path*', '/login'],
};
