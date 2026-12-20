import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from "@/lib/supabase/env";

/**
 * Next 16 "proxy" (formerly middleware): keeps the Supabase session cookie fresh on every editor/app request,
 * so Server Components (which cannot write cookies) always see a valid session.
 * Local-only mode (no Supabase env): does nothing.
 */
export async function proxy(request: NextRequest) {
  if (!supabaseConfigured()) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
        for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
      },
    },
  });

  // getUser() validates the token with Supabase Auth and refreshes it when it has expired.
  // Nothing may run between creating the client and this call (see @supabase/ssr docs).
  try {
    await supabase.auth.getUser();
  } catch {
    // Supabase unreachable: carry on signed-out rather than failing the page.
  }
  return response;
}

export const config = {
  matcher: [
    // Everything except static assets, public published sites (/s/*) and public APIs: anonymous visitors there
    // never carry a BolSite session, so refreshing would only add latency.
    "/((?!_next/static|_next/image|favicon\\.ico|icon\\.svg|opengraph-image|s/|api/public/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
