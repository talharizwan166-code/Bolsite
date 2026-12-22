import type { Metadata } from "next";
import { InboxPage } from "@/components/inbox/InboxPage";

export const metadata: Metadata = { title: "Inbox · BolSite", robots: { index: false } };

export default function Inbox() {
  return <InboxPage />;
}
