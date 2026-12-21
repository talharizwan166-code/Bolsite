import Link from "next/link";

/** /s/<slug> for a slug that does not exist or is not published (status 404). */
export default function PublishedSiteNotFound() {
  return (
    <main className="grid flex-1 place-items-center bg-white p-8 text-center text-neutral-900">
      <div className="max-w-md space-y-4">
        <p className="text-sm font-medium tracking-wide text-neutral-500 uppercase">404</p>
        <h1 className="text-3xl font-bold">This site is not available</h1>
        <p className="text-neutral-600">
          The address may be mistyped, or the owner has not published this site yet.
          <span lang="ur" dir="rtl" className="mt-2 block font-[family-name:var(--font-site-naskh)]">
            یہ ویب سائٹ دستیاب نہیں ہے۔
          </span>
        </p>
        <Link href="/" className="inline-block rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white">
          Made with BolSite
        </Link>
      </div>
    </main>
  );
}
