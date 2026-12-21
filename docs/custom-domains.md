# Custom domains for published BolSite sites (plan, not built)

Prompt 10.2. Today a published site lives at `https://<bolsite-host>/s/<slug>`. This note explains how a customer
could use their own address (e.g. `sugarandcrumb.pk`) or a BolSite subdomain (e.g. `sugar-and-crumb.bolsite.app`),
what each option needs, and what it costs. Facts about Vercel were checked on 2026-12-21; recheck before building.

## The rule that decides most of this: Hobby is non-commercial

Vercel's Hobby plan is free but **for personal, non-commercial use only**; all commercial use needs Pro or Enterprise
([fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines), [terms](https://vercel.com/terms)).
As an FYP / free demo, BolSite on Hobby is fine. The moment BolSite charges customers (or hosts businesses' sites as a
service), it should move to **Pro: $20 per month per seat**, which includes $20 of usage credit
([pricing](https://vercel.com/pricing)). Every option below works technically on Hobby, but options B and C are
really for a commercial BolSite.

## How any option plugs into the current code

All options end the same way: a request arrives with some `Host` header, and BolSite must render the right published
site. That is one change in `proxy.ts`:

```text
Host = bolsite's own host            → normal app (as now)
Host = <slug>.bolsite.app            → rewrite to /s/<slug>
Host = a customer's verified domain  → look up its slug (cached) → rewrite to /s/<slug>
anything else                        → 404
```

The page, the cache tags, the OG image and the 404 handling built in 10.1 stay the same. Canonical URLs and
`metadataBase` would use the custom host when one is set.

## Option A: wildcard subdomains (`<slug>.bolsite.app`)

1. Buy one domain for BolSite (a `.app` or `.com` is typically about $10–20 per year at a registrar; check current
   prices). This is the only purchase.
2. In Vercel, add `bolsite.app` and `*.bolsite.app` to the project. A wildcard certificate needs Vercel to answer
   the DNS challenge, so either point the domain's nameservers to `ns1.vercel-dns.com` / `ns2.vercel-dns.com`, or
   delegate only `_acme-challenge` if the nameservers must stay elsewhere
   ([configuring domains](https://vercel.com/docs/platforms/multi-tenant-platforms/configuring-domains)).
3. `proxy.ts` maps `<slug>.bolsite.app` to `/s/<slug>`. No database change: the slug already is the subdomain.
4. Recommended once sites run on subdomains: submit `bolsite.app` to the Public Suffix List, so browsers treat each
   subdomain as a separate site for cookies (Vercel's multi-tenant docs recommend this).

- Cost: the domain (about $10–20 per year). Vercel: free on Hobby (non-commercial), $20/month on Pro.
- Effort: small (one proxy rule, one setting, no per-customer work). Certificates: one wildcard cert covers all.
- Limits: one level only (`a.bolsite.app`, not `a.b.bolsite.app`).

## Option B: the customer's own domain, automated with the Vercel API

1. New table `custom_domains (id, project_id → projects, domain unique, verified boolean, created_at)` with RLS
   (owners see their own rows); writes only through a BolSite route (service role), like projects.
2. "Connect a domain" in the Publish dialog: BolSite calls the Vercel REST API
   `POST /v10/projects/{project}/domains` to add `sugarandcrumb.pk` (and `www.`), then
   `GET /v6/domains/{domain}/config` to show the exact DNS records to add (an A record for the apex, a CNAME for
   `www`; values can differ per project, so always read them from the API)
   ([add a domain to a project](https://vercel.com/docs/rest-api/projects/add-a-domain-to-a-project),
   [domain management](https://vercel.com/docs/multi-tenant/domain-management)).
3. The owner adds the records at their registrar (for `.pk`, through their PKNIC registrar). BolSite polls
   `verifyProjectDomain` until it is verified; Vercel then issues the SSL certificate automatically (usually a few
   minutes after DNS is right; DNS itself can take up to 48 hours).
4. `proxy.ts` resolves the host to the slug (cached for a minute, like `publishedSlugExists`).
5. Removing a domain calls `DELETE` on the project domain, then deletes the row.

- Cost for BolSite: Vercel Pro ($20/month per seat) once commercial. Hobby allows only **50 custom domains per
  project**, which also caps it; Pro is "unlimited" with a soft limit around 100,000
  ([multi-tenant limits](https://vercel.com/docs/platforms/multi-tenant-platforms/limits)).
- Cost for the customer: their domain's yearly registration fee (paid to their registrar, not to BolSite).
- Needs: a Vercel API token, as a server-only environment variable (`VERCEL_API_TOKEN`), never in the browser.
- Effort: medium (a table, three routes, a status UI, a proxy lookup, error states for wrong DNS).
- Risks: someone tries to add a domain they do not own. Vercel's verification (DNS records or a TXT challenge)
  handles this; BolSite must only mark a domain verified when Vercel says so.

## Option C: manual setup (good for the first few customers)

The owner sends their domain; an admin adds it in the Vercel dashboard and inserts the `custom_domains` row by hand;
the owner adds the DNS records Vercel shows. Same proxy lookup as option B, no API integration.

- Cost: same as B. Effort: tiny to build, a few minutes of admin work per customer. Does not scale, but is a fine
  way to learn what customers need before automating.

## Recommendation

1. **Now (free, FYP):** keep `/s/<slug>`. Nothing to pay, nothing to configure.
2. **When BolSite has its own domain:** option A (wildcard subdomains). Cheapest, looks professional, one setting.
3. **When customers pay:** move to Vercel Pro, then option C for the first customers and option B once there are
   more than a handful. Show customers the DNS records with copy buttons and a live "Verified / Waiting for DNS" badge.

Not covered here: email on custom domains (Resend needs its own domain verification, Prompt 11.2), and
`www` ↔ apex redirects (add both to the project and redirect one to the other).
