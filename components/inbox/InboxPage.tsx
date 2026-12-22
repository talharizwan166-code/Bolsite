"use client";

import { Inbox, LogIn, PenLine, RefreshCw, Search, Settings2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { UserMenu } from "@/components/auth/UserMenu";
import { BrandMark } from "@/components/editor/BrandMark";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/auth/use-auth";
import {
  DEFAULT_FILTER,
  LOCAL_CHANGE_MS,
  SUBMISSION_STATUSES,
  mergeFetched,
  type LocalChange,
  applyStatus,
  deleteSubmission,
  fetchInbox,
  filterItems,
  projectsIn,
  removeItem,
  bookingDays,
  previewOf,
  senderOf,
  setSubmissionStatus,
  unreadCount,
  type InboxFilter,
  type InboxItem,
  type SubmissionStatus,
} from "@/lib/inbox";
import { useT, type UIKey } from "@/lib/i18n";
import { useSettings } from "@/lib/settings";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { refreshUnread, useInboxLive } from "@/lib/use-inbox-live";
import { cn } from "@/lib/utils";
import { formatMoney } from "@/lib/order";
import { EmailSettingsDialog } from "./EmailSettingsDialog";
import { InboxDetail, formatBookingDay } from "./InboxDetail";
import { KIND_LABEL, STATUS_LABEL, StatusPill, formatWhen } from "./inbox-ui";

/** /inbox: every submission from the owner's published sites, newest first, with filters and a detail panel. */
export function InboxPage() {
  const t = useT();
  const ui = useSettings((s) => s.uiLanguage);
  const { status, user } = useAuth();
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<InboxFilter>(DEFAULT_FILTER);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<InboxItem | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const firstLoad = useRef(true);
  // Changes made here that a reload may not show yet (Realtime can trigger a fetch just before our write lands).
  const pending = useRef(new Map<string, LocalChange>());

  useEffect(() => {
    void useSettings.persist.rehydrate();
  }, []);

  const changeStatus = useCallback(
    async (item: InboxItem, next: SubmissionStatus) => {
      const supabase = getSupabaseBrowser();
      if (!supabase || item.status === next) return;
      pending.current.set(item.id, { status: next, until: Date.now() + LOCAL_CHANGE_MS });
      setItems((list) => (list ? applyStatus(list, item.id, next) : list));
      const ok = await setSubmissionStatus(supabase, item.id, next).catch(() => false);
      if (!ok) {
        pending.current.delete(item.id);
        setItems((list) => (list ? applyStatus(list, item.id, item.status) : list));
        toast.error(t("actionFailed"));
      }
      void refreshUnread();
    },
    [t],
  );

  const open = useCallback(
    (item: InboxItem) => {
      setSelectedId(item.id);
      if (item.status === "new") void changeStatus(item, "read");
    },
    [changeStatus],
  );

  // State is only set in the promise callbacks (never synchronously when an effect calls load).
  const load = useCallback(() => {
    const supabase = getSupabaseBrowser();
    if (!supabase) return;
    fetchInbox(supabase).then(
      (fetched) => {
        const merged = mergeFetched(fetched, pending.current, Date.now());
        pending.current = merged.pending;
        const list = merged.items;
        setItems(list);
        setFailed(false);
        // From the email's "Open Inbox" link: /inbox?item=<id> opens that message once.
        if (firstLoad.current) {
          firstLoad.current = false;
          const wanted = new URLSearchParams(window.location.search).get("item");
          const hit = wanted && list.find((i) => i.id === wanted);
          if (hit) open(hit);
        }
      },
      () => setFailed(true),
    );
  }, [open]);

  useEffect(() => {
    if (status === "signed-in") load();
  }, [status, load]);
  useInboxLive(load);

  const visible = useMemo(() => (items ? filterItems(items, filter) : []), [items, filter]);
  const projects = useMemo(() => (items ? projectsIn(items) : []), [items]);
  const selected = items?.find((i) => i.id === selectedId) ?? null;
  const unread = items ? unreadCount(items) : 0;

  const remove = async (item: InboxItem) => {
    const supabase = getSupabaseBrowser();
    setConfirmDelete(null);
    if (!supabase) return;
    const before = items;
    pending.current.set(item.id, { deleted: true, until: Date.now() + LOCAL_CHANGE_MS });
    setItems((list) => (list ? removeItem(list, item.id) : list));
    if (selectedId === item.id) setSelectedId(null);
    const ok = await deleteSubmission(supabase, item.id).catch(() => false);
    if (!ok) {
      pending.current.delete(item.id);
      setItems(before);
      toast.error(t("actionFailed"));
    }
    void refreshUnread();
  };

  return (
    <div dir={ui === "ur" ? "rtl" : "ltr"} lang={ui} className="flex h-dvh flex-col bg-background text-foreground">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-sidebar px-4">
        <Link href="/" aria-label="BolSite home">
          <BrandMark />
        </Link>
        <h1 className="ms-1 flex items-center gap-2 text-sm font-medium">
          <Inbox className="size-4 text-muted-foreground" aria-hidden /> {t("inbox")}
          {unread > 0 && (
            <span className="rounded-full bg-brand-fill px-2 py-0.5 text-[11px] font-semibold text-brand-foreground" data-testid="inbox-unread">
              {t("unreadCount", { n: unread })}
            </span>
          )}
        </h1>
        <div className="ms-auto flex items-center gap-1">
          {status === "signed-in" && (
            <>
              <Button variant="ghost" size="sm" onClick={() => setSettingsOpen(true)}>
                <Settings2 /> <span className="hidden sm:inline">{t("emailSettings")}</span>
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label={t("refresh")} onClick={load}>
                <RefreshCw />
              </Button>
            </>
          )}
          <Link href="/editor" className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <PenLine /> <span className="hidden sm:inline">{t("backToEditor")}</span>
          </Link>
          <UserMenu />
        </div>
      </header>

      {status === "loading" ? (
        <Centered>{t("loading")}</Centered>
      ) : status === "local-only" ? (
        <Centered testId="inbox-local-only">{t("inboxLocalOnly")}</Centered>
      ) : status === "signed-out" ? (
        <Centered testId="inbox-signed-out">
          <p>{t("inboxSignIn")}</p>
          <Link href="/login?next=/inbox" className={cn(buttonVariants(), "mt-4 bg-brand-fill text-brand-foreground hover:bg-brand-fill/85")}>
            <LogIn /> {t("signIn")}
          </Link>
        </Centered>
      ) : (
        <div className="flex min-h-0 flex-1">
          <section className={cn("flex min-h-0 w-full flex-col border-e md:w-[380px] md:shrink-0 lg:w-[420px]", selected && "hidden md:flex")} aria-label={t("inbox")}>
            <Filters filter={filter} onChange={setFilter} projects={projects} />
            {failed && items === null ? (
              <Centered>{t("inboxLoadFailed")}</Centered>
            ) : items === null ? (
              <Centered>{t("loading")}</Centered>
            ) : items.length === 0 ? (
              <Centered testId="inbox-empty">{t("inboxEmpty")}</Centered>
            ) : visible.length === 0 ? (
              <Centered>{t("inboxNoMatch")}</Centered>
            ) : (
              <ul className="min-h-0 flex-1 overflow-y-auto" data-testid="inbox-list">
                {filter.kind === "booking"
                  ? // Bookings as a simple day list: by booked day, then time.
                    bookingDays(visible).map((day) => (
                      <li key={day.date} data-testid="booking-day">
                        <h3 className="sticky top-0 z-10 border-b bg-sidebar/95 px-4 py-1.5 text-xs font-semibold text-muted-foreground backdrop-blur">
                          {formatBookingDay(day.date, ui)}
                        </h3>
                        <ul>
                          {day.items.map((item) => (
                            <ListRow key={item.id} item={item} active={item.id === selectedId} onOpen={() => open(item)} ui={ui} />
                          ))}
                        </ul>
                      </li>
                    ))
                  : visible.map((item) => <ListRow key={item.id} item={item} active={item.id === selectedId} onOpen={() => open(item)} ui={ui} />)}
              </ul>
            )}
          </section>
          <section className={cn("min-h-0 min-w-0 flex-1 flex-col", selected ? "flex" : "hidden md:flex")}>
            {selected ? (
              <InboxDetail
                item={selected}
                ui={ui}
                onBack={() => setSelectedId(null)}
                onStatus={(s) => void changeStatus(selected, s)}
                onDelete={() => setConfirmDelete(selected)}
              />
            ) : (
              <Centered>{t("selectMessage")}</Centered>
            )}
          </section>
        </div>
      )}

      <EmailSettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} email={user?.email ?? ""} />
      <Dialog open={confirmDelete !== null} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("deleteMessageTitle")}</DialogTitle>
            <DialogDescription>{t("deleteMessageText")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(null)}>
              {t("cancel")}
            </Button>
            <Button variant="destructive" onClick={() => confirmDelete && void remove(confirmDelete)}>
              <Trash2 /> {t("delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Centered({ children, testId }: { children: React.ReactNode; testId?: string }) {
  return (
    <div className="grid flex-1 place-items-center p-8 text-center text-sm text-muted-foreground" data-testid={testId}>
      <div className="max-w-sm">{children}</div>
    </div>
  );
}

function ListRow({ item, active, onOpen, ui }: { item: InboxItem; active: boolean; onOpen: () => void; ui: "en" | "ur" }) {
  const t = useT();
  const s = senderOf(item);
  const unread = item.status === "new";
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-current={active ? "true" : undefined}
        data-status={item.status}
        className={cn(
          "flex w-full flex-col gap-1 border-b px-4 py-3 text-start transition-colors hover:bg-muted/50 focus-visible:bg-muted/60 focus-visible:outline-none",
          active && "bg-muted/70",
        )}
      >
        <span className="flex items-center gap-2">
          {unread && <span className="size-2 shrink-0 rounded-full bg-brand" aria-label={t("statusNew")} />}
          <span className={cn("min-w-0 flex-1 truncate text-sm", unread ? "font-semibold" : "font-medium")} dir="auto">
            {s.name}
          </span>
          <time className="shrink-0 text-[11px] text-muted-foreground">{formatWhen(item.createdAt, ui)}</time>
        </span>
        <span className="line-clamp-2 text-[13px] text-muted-foreground" dir="auto">
          {previewOf(item, formatMoney)}
        </span>
        <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <span className="truncate" dir="auto">
            {item.projectName}
          </span>
          <span aria-hidden>·</span>
          <span>{t(KIND_LABEL[item.kind])}</span>
          {!unread && (
            <span className="ms-auto">
              <StatusPill status={item.status} />
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

const selectClass =
  "h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-xs text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

function Filters({ filter, onChange, projects }: { filter: InboxFilter; onChange: (f: InboxFilter) => void; projects: { id: string; name: string }[] }) {
  const t = useT();
  const set = (patch: Partial<InboxFilter>) => onChange({ ...filter, ...patch });
  const statusOptions: [InboxFilter["status"], UIKey][] = [["inbox", "statusInbox"], ...SUBMISSION_STATUSES.map((s) => [s, STATUS_LABEL[s]] as [SubmissionStatus, UIKey]), ["all", "statusAll"]];
  return (
    <div className="flex flex-col gap-2 border-b p-3">
      <label className="relative">
        <span className="sr-only">{t("searchInbox")}</span>
        <Search className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input value={filter.q} onChange={(e) => set({ q: e.target.value })} placeholder={t("searchInbox")} className="h-8 ps-8 text-sm" type="search" />
      </label>
      <div className="flex gap-2">
        <select aria-label={t("filterSite")} className={selectClass} value={filter.project} onChange={(e) => set({ project: e.target.value })}>
          <option value="all">{t("allSites")}</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <select aria-label={t("filterKind")} className={selectClass} value={filter.kind} onChange={(e) => set({ kind: e.target.value as InboxFilter["kind"] })}>
          <option value="all">{t("allKinds")}</option>
          {(["contact", "order", "booking"] as const).map((k) => (
            <option key={k} value={k}>
              {t(KIND_LABEL[k])}
            </option>
          ))}
        </select>
        <select aria-label={t("filterStatus")} className={selectClass} value={filter.status} onChange={(e) => set({ status: e.target.value as InboxFilter["status"] })}>
          {statusOptions.map(([value, label]) => (
            <option key={value} value={value}>
              {t(label)}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
