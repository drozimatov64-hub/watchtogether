import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { publicOrigin } from "@/lib/server/origin";

const PUBLIC_PATHS = ["/", "/features", "/about", "/login", "/register", "/forgot-password", "/reset-password", "/auth/callback", "/auth/confirm", "/admin/login"];
const GUEST_ONLY = ["/login", "/register", "/forgot-password"];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.includes(pathname) || pathname.startsWith("/_next") || pathname === "/manifest.webmanifest" || pathname === "/sw.js" || pathname === "/offline.html" || pathname === "/icon.svg" || pathname.startsWith("/icons/") || pathname.startsWith("/api/health") || pathname.startsWith("/api/livekit");
}

/** Refreshes the session cookie and redirects unauthenticated users away from protected routes. */
export async function updateSession(request: NextRequest) {
  request.headers.set("x-pathname", request.nextUrl.pathname);
  let response = NextResponse.next({ request });

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });

  // getUser() validates the JWT with the Auth server (never trust getSession() on the server)
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { pathname } = request.nextUrl;

  if (!user && !isPublic(pathname)) {
    const url = request.nextUrl.clone();
    if (pathname.startsWith("/admin")) {
      url.pathname = "/admin/login";
      url.search = "";
      return NextResponse.redirect(new URL(`${url.pathname}${url.search}`, publicOrigin(request)));
    }
    url.pathname = "/login";
    url.search = "";
    url.searchParams.set("next", pathname + request.nextUrl.search);
    return NextResponse.redirect(new URL(`${url.pathname}${url.search}`, publicOrigin(request)));
  }
  if (user && GUEST_ONLY.includes(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(new URL(`${url.pathname}${url.search}`, publicOrigin(request)));
  }
  return response;
}
