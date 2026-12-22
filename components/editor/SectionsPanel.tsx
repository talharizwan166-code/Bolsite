"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@/lib/dnd-modifiers";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  CalendarClock,
  Contact,
  Eye,
  EyeOff,
  GalleryHorizontalEnd,
  GripVertical,
  Info,
  LayoutTemplate,
  ListChecks,
  MessageCircle,
  MessageSquareQuote,
  PanelBottom,
  PanelTop,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import { useEditorStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";
import type { Section, SectionType } from "@/types/site";

export const SECTION_META: Record<SectionType, { label: string; icon: LucideIcon }> = {
  navbar: { label: "Navbar", icon: PanelTop },
  hero: { label: "Hero", icon: LayoutTemplate },
  features: { label: "Features", icon: ListChecks },
  menu: { label: "Menu", icon: UtensilsCrossed },
  gallery: { label: "Gallery", icon: GalleryHorizontalEnd },
  testimonials: { label: "Testimonials", icon: MessageSquareQuote },
  about: { label: "About", icon: Info },
  contact: { label: "Contact", icon: Contact },
  footer: { label: "Footer", icon: PanelBottom },
  whatsapp: { label: "WhatsApp", icon: MessageCircle },
  booking: { label: "Booking", icon: CalendarClock },
};

/** A short human hint for a section row: its heading, title or logo text. */
function summary(section: Section): string {
  const p = section.props as Record<string, unknown>;
  const text = p.heading ?? p.title ?? p.logoText ?? p.text ?? p.label;
  return typeof text === "string" ? text : "";
}

/**
 * Sections tab: every section in page order. Drag (or focus the handle and use Space + arrow keys) to
 * reorder; the eye hides a section without deleting it. Each change is one undoable operation, the same ones the agent uses.
 */
export function SectionsPanel() {
  const sections = useEditorStore((s) => s.site.sections);
  const t = useT();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const index = sections.findIndex((s) => s.id === over.id);
    const section = sections.find((s) => s.id === active.id);
    if (index === -1 || !section) return;
    useEditorStore
      .getState()
      .applyOperations([{ op: "move_section_to", args: { sectionId: section.id, index } }], `Moved ${SECTION_META[section.type].label} to position ${index + 1}`);
  };

  if (!sections.length) {
    return <p className="px-4 pt-10 text-center text-[13px] text-muted-foreground">{t("noSections")}</p>;
  }

  return (
    <div className="px-3 py-4">
      <p className="mb-3 px-1 text-[11px] text-muted-foreground">{t("sectionsHint")}</p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={onDragEnd}>
        <SortableContext items={sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          <ul className="flex flex-col gap-1.5" aria-label="Sections">
            {sections.map((s) => (
              <SectionRow key={s.id} section={s} />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </div>
  );
}

function SectionRow({ section }: { section: Section }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: section.id });
  const meta = SECTION_META[section.type];
  const Icon = meta.icon;
  const hidden = Boolean(section.hidden);

  const toggle = () =>
    useEditorStore
      .getState()
      .applyOperations([{ op: "set_section_hidden", args: { sectionId: section.id, hidden: !hidden } }], `${hidden ? "Showed" : "Hid"} the ${meta.label.toLowerCase()} section`);

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-section-row={section.id}
      className={cn(
        "group flex items-center gap-2 rounded-lg border bg-card/60 py-1.5 ps-1 pe-1.5 transition-shadow",
        isDragging && "relative z-10 shadow-lg ring-2 ring-brand/40",
        hidden && "opacity-60",
      )}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        aria-label={`Drag to reorder ${meta.label}`}
        className="grid size-7 shrink-0 cursor-grab touch-none place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-4" aria-hidden />
      </button>
      <span className="grid size-7 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
        <Icon className="size-3.5" aria-hidden />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn("text-[13px] font-medium", hidden && "line-through decoration-muted-foreground/60")}>{meta.label}</span>
        <span className="truncate text-[11px] text-muted-foreground">{summary(section) || "\u00a0"}</span>
      </span>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={hidden}
        aria-label={hidden ? `Show ${meta.label}` : `Hide ${meta.label}`}
        className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        {hidden ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
      </button>
    </li>
  );
}
