import { NextResponse, type NextRequest } from "next/server";

/*
 * Content-Security-Policy for every page. The sign-in token lives in localStorage, so the policy
 * makes sure only this app's own scripts can run: each response gets a fresh nonce, Next.js puts
 * it on its scripts (it reads it from the request's CSP header), and the root layout puts it on
 * the theme script. Anything injected without the nonce is refused by the browser.
 */
const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api";
const apiOrigin = (() => {
  try {
    return new URL(API).origin;
  } catch {
    return "";
  }
})();
const socketOrigin = apiOrigin.replace(/^http/, "ws");
const dev = process.env.NODE_ENV !== "production";

export function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = [
    "default-src 'self'",
    // 'strict-dynamic': scripts with the nonce may load the app's other chunks. Development
    // also needs eval for fast refresh.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    // Tailwind's stylesheet, plus style attributes React sets (and the phone-table rules).
    "style-src 'self' 'unsafe-inline'",
    // Website pictures may be any https address an editor entered; avatars come from the API.
    `img-src 'self' data: blob: https: ${apiOrigin}`,
    `media-src 'self' blob: ${apiOrigin}`,
    "font-src 'self'",
    `connect-src 'self' ${apiOrigin} ${socketOrigin}${dev ? " ws:" : ""}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  const headers = new Headers(request.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      // Pages only: not built files, pictures or the service worker.
      source: "/((?!_next/static|_next/image|epr/|sw.js|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
