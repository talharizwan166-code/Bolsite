import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { NOT_FOUND_HTML, publishedSlugExists } from "@/lib/server/published-exists";
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabaseConfigured } from "@/lib/supabase/env";

/**
 * Next 16 "proxy" (formerly middleware): keeps the Supabase session cookie fresh on every editor/app request,
 * so Server Components (which cannot write cookies) always see a valid session.
 * Local-only mode (no Supabase env): does nothing.
 */
export async function proxy(request: NextRequest) {
  // Published sites (/s/<slug>): no session work, only a real 404 status for unknown / unpublished slugs.
  const published = /^\/s\/([^/]+)\/?$/.exec(request.nextUrl.pathname);
  if (published) {
    const exists = await publishedSlugExists(decodeURIComponent(published[1]));
    if (exists === false) {
      return new NextResponse(NOT_FOUND_HTML, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
    }
    return NextResponse.next();
  }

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
    // A published site's page itself (not its OG image): 404 check only, see above.
    "/s/:slug",
  ],
};
