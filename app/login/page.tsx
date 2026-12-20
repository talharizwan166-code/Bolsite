import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { getAuthProviders } from "@/lib/auth/providers";
import { safeNext } from "@/lib/auth/redirect";
import { getCurrentUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Sign in · BolSite", robots: { index: false } };

/**
 * The static shell (the form with its button disabled) prerenders; the part that reads cookies and
 * searchParams streams in behind Suspense (Cache Components rule: runtime data only inside a boundary).
 */
export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Suspense fallback={<LoginForm next="/editor" providers={null} error={null} />}>
      <LoginGate searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginGate({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const params = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const next = safeNext(one(params.next));
  // Already signed in: nothing to do here.
  if (await getCurrentUser()) redirect(next);
  const providers = await getAuthProviders();
  return <LoginForm next={next} providers={providers} error={one(params.error) ?? null} />;
}
