import type { Metadata } from "next";
import { EditorShell } from "@/components/editor/EditorShell";

export const metadata: Metadata = { title: "Editor · BolSite" };

export default function EditorPage() {
  return <EditorShell />;
}
