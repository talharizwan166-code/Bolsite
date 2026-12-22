import { nanoid } from "nanoid";
import { z } from "zod";
import {
  ALIGN_KEYS,
  HexColor,
  PADDING_KEYS,
  SECTION_PROPS,
  SECTION_TYPES,
  SectionStyleSchema,
  SITE_LANGUAGES,
  SiteSchema as SiteSchemaZod,
  ThemeSchema,
} from "@/lib/schema";
import type { Section, SectionStyle, SectionType, SiteSchema } from "@/types/site";

/**
 * Typed, pure edit operations on a SiteSchema.
 *
 * Every function returns a NEW site and never mutates its input. After each operation the
 * whole site is re-validated with Zod; on any problem an OperationError is thrown and the
 * caller keeps the old site.
 */

/* ------------------------------------------------------------------ */
/* Errors + helpers                                                    */
/* ------------------------------------------------------------------ */

export class OperationError extends Error {
  constructor(
    public readonly op: string,
    message: string,
  ) {
    super(`${op}: ${message}`);
    this.name = "OperationError";
  }
}

function formatIssues(error: z.ZodError): string {
  return error.issues
    .map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message))
    .join("; ");
}

const newSectionId = () => `sec_${nanoid(8)}`;
const newSiteId = () => `site_${nanoid(8)}`;

/** Array-valued props per section type: the valid `listKey`s for the list operations. */
export const LIST_KEYS: Record<SectionType, readonly string[]> = {
  navbar: ["links"],
  hero: [],
  features: ["items"],
  menu: ["items"],
  gallery: ["images"],
  testimonials: ["items"],
  about: [],
  contact: [],
  footer: ["links"],
  whatsapp: [],
  booking: ["services"],
};

/** Style used when a new section does not specify one. */
const DEFAULT_STYLE: Record<SectionType, SectionStyle> = {
  navbar: { align: "left", padding: "sm" },
  hero: { align: "left", padding: "lg" },
  features: { align: "center", padding: "lg" },
  menu: { align: "center", padding: "lg" },
  gallery: { align: "center", padding: "lg" },
  testimonials: { align: "center", padding: "lg" },
  about: { align: "left", padding: "lg" },
  contact: { align: "center", padding: "lg" },
  footer: { align: "center", padding: "md" },
  whatsapp: { align: "center", padding: "md" },
  booking: { align: "center", padding: "lg" },
};

/* ------------------------------------------------------------------ */
/* Argument schemas (one per operation)                                */
/* ------------------------------------------------------------------ */

const SectionId = z.string().min(1).max(32);
const SectionTypeArg = z.enum(SECTION_TYPES as [SectionType, ...SectionType[]]);
const PropsArg = z.record(z.string(), z.unknown());
const ListIndex = z.number().int().min(0);

const NewSectionArg = z.object({
  type: SectionTypeArg,
  props: PropsArg,
  style: SectionStyleSchema.partial().optional(),
});

export const CreateSiteArgs = z.object({
  name: z.string().min(1).max(80),
  theme: ThemeSchema,
  sections: z.array(NewSectionArg).max(40),
});

export const AddSectionArgs = NewSectionArg.extend({
  position: z
    .union([z.enum(["start", "end"]), z.object({ after: SectionId })])
    .optional(),
});

export const RemoveSectionArgs = z.object({ sectionId: SectionId });

export const MoveSectionArgs = z.object({ sectionId: SectionId, direction: z.enum(["up", "down"]) });

/** `null` removes an optional prop (e.g. drop the hero image). */
export const UpdateSectionPropsArgs = z.object({ sectionId: SectionId, props: PropsArg });

/** `background: null` clears the section's custom background. */
export const UpdateSectionStyleArgs = z.object({
  sectionId: SectionId,
  style: z
    .object({
      align: z.enum(ALIGN_KEYS).optional(),
      padding: z.enum(PADDING_KEYS).optional(),
      background: HexColor.nullable().optional(),
    })
    .strict(),
});

export const UpdateListItemArgs = z.object({
  sectionId: SectionId,
  listKey: z.string().min(1),
  index: ListIndex,
  value: z.unknown(),
});

export const AddListItemArgs = z.object({ sectionId: SectionId, listKey: z.string().min(1), value: z.unknown() });

export const RemoveListItemArgs = z.object({ sectionId: SectionId, listKey: z.string().min(1), index: ListIndex });

export const SetThemeArgs = ThemeSchema.partial().strict();

export const RenameSiteArgs = z.object({ name: z.string().trim().min(1).max(80) });

export const SetSectionHiddenArgs = z.object({ sectionId: SectionId, hidden: z.boolean() });

export const DuplicateSectionArgs = z.object({ sectionId: SectionId });

/** Switch the site's content language ("ur" = right-to-left with Urdu fonts). Text is not translated. */
export const SetSiteLanguageArgs = z.object({ language: z.enum(SITE_LANGUAGES) });

/** Move a section to a 0-based position (drag and drop). */
export const MoveSectionToArgs = z.object({ sectionId: SectionId, index: ListIndex });

/** Turn online ordering on/off for EVERY item of a menu ("menu se order lene ka option do"). */
export const SetMenuOrderingArgs = z.object({ sectionId: SectionId, orderable: z.boolean() });

export const OPERATION_ARGS = {
  create_site: CreateSiteArgs,
  add_section: AddSectionArgs,
  remove_section: RemoveSectionArgs,
  move_section: MoveSectionArgs,
  update_section_props: UpdateSectionPropsArgs,
  update_section_style: UpdateSectionStyleArgs,
  update_list_item: UpdateListItemArgs,
  add_list_item: AddListItemArgs,
  remove_list_item: RemoveListItemArgs,
  set_theme: SetThemeArgs,
  rename_site: RenameSiteArgs,
  set_section_hidden: SetSectionHiddenArgs,
  move_section_to: MoveSectionToArgs,
  set_site_language: SetSiteLanguageArgs,
  duplicate_section: DuplicateSectionArgs,
  set_menu_ordering: SetMenuOrderingArgs,
} as const;

export type OperationName = keyof typeof OPERATION_ARGS;
export const OPERATION_NAMES = Object.keys(OPERATION_ARGS) as OperationName[];

/** A single edit: `{ op: "set_theme", args: { primary: "#EC4899" } }`. */
export const OperationSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("create_site"), args: CreateSiteArgs }),
  z.object({ op: z.literal("add_section"), args: AddSectionArgs }),
  z.object({ op: z.literal("remove_section"), args: RemoveSectionArgs }),
  z.object({ op: z.literal("move_section"), args: MoveSectionArgs }),
  z.object({ op: z.literal("update_section_props"), args: UpdateSectionPropsArgs }),
  z.object({ op: z.literal("update_section_style"), args: UpdateSectionStyleArgs }),
  z.object({ op: z.literal("update_list_item"), args: UpdateListItemArgs }),
  z.object({ op: z.literal("add_list_item"), args: AddListItemArgs }),
  z.object({ op: z.literal("remove_list_item"), args: RemoveListItemArgs }),
  z.object({ op: z.literal("set_theme"), args: SetThemeArgs }),
  z.object({ op: z.literal("rename_site"), args: RenameSiteArgs }),
  z.object({ op: z.literal("set_section_hidden"), args: SetSectionHiddenArgs }),
  z.object({ op: z.literal("move_section_to"), args: MoveSectionToArgs }),
  z.object({ op: z.literal("set_site_language"), args: SetSiteLanguageArgs }),
  z.object({ op: z.literal("duplicate_section"), args: DuplicateSectionArgs }),
  z.object({ op: z.literal("set_menu_ordering"), args: SetMenuOrderingArgs }),
]);

export type Operation = z.infer<typeof OperationSchema>;
type ArgsOf<N extends OperationName> = z.infer<(typeof OPERATION_ARGS)[N]>;

/* ------------------------------------------------------------------ */
/* Section helpers                                                     */
/* ------------------------------------------------------------------ */

function findIndex(site: SiteSchema, op: string, sectionId: string): number {
  const i = site.sections.findIndex((s) => s.id === sectionId);
  if (i === -1) {
    const ids = site.sections.map((s) => `${s.id} (${s.type})`).join(", ") || "none";
    throw new OperationError(op, `No section with id "${sectionId}". Existing sections: ${ids}`);
  }
  return i;
}

/** Reject keys the section type does not have, so typos are reported instead of silently dropped. */
function checkPropKeys(op: string, type: SectionType, props: Record<string, unknown>) {
  const allowed = Object.keys(SECTION_PROPS[type].shape);
  const unknown = Object.keys(props).filter((k) => !allowed.includes(k));
  if (unknown.length) {
    throw new OperationError(op, `Unknown prop(s) ${unknown.join(", ")} for a ${type} section. Allowed: ${allowed.join(", ")}`);
  }
}

/** Build and validate a section (props checked against its type for a precise error message). */
function buildSection(op: string, input: z.infer<typeof NewSectionArg>): Section {
  checkPropKeys(op, input.type, input.props);
  const props = SECTION_PROPS[input.type].safeParse(input.props);
  if (!props.success) throw new OperationError(op, `Invalid ${input.type} props: ${formatIssues(props.error)}`);
  return {
    id: newSectionId(),
    type: input.type,
    style: { ...DEFAULT_STYLE[input.type], ...input.style },
    props: props.data,
  } as Section;
}

function replaceSection(site: SiteSchema, index: number, section: Section): SiteSchema {
  const sections = site.sections.slice();
  sections[index] = section;
  return { ...site, sections };
}

function getList(site: SiteSchema, op: string, sectionId: string, listKey: string) {
  const index = findIndex(site, op, sectionId);
  const section = site.sections[index];
  const keys = LIST_KEYS[section.type];
  if (!keys.includes(listKey)) {
    throw new OperationError(
      op,
      keys.length
        ? `A ${section.type} section has no list "${listKey}". Lists: ${keys.join(", ")}`
        : `A ${section.type} section has no lists`,
    );
  }
  const list = (section.props as Record<string, unknown>)[listKey] as unknown[];
  const withList = (next: unknown[]) =>
    replaceSection(site, index, { ...section, props: { ...section.props, [listKey]: next } } as Section);
  return { list, withList };
}

function checkListIndex(op: string, list: unknown[], index: number, listKey: string) {
  if (index >= list.length) {
    throw new OperationError(op, `Index ${index} is out of range: "${listKey}" has ${list.length} item(s) (0-based)`);
  }
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/* ------------------------------------------------------------------ */
/* Operations                                                          */
/* ------------------------------------------------------------------ */

export function createSite(site: SiteSchema, args: ArgsOf<"create_site">): SiteSchema {
  return {
    id: newSiteId(),
    name: args.name,
    // A new site keeps the chosen content language (an Urdu project stays Urdu).
    ...(site.language ? { language: site.language } : {}),
    theme: args.theme,
    sections: args.sections.map((s) => buildSection("create_site", s)),
  };
}

export function addSection(site: SiteSchema, args: ArgsOf<"add_section">): SiteSchema {
  const section = buildSection("add_section", args);
  const sections = site.sections.slice();
  const pos = args.position ?? "end";
  if (pos === "start") sections.unshift(section);
  else if (pos === "end") sections.push(section);
  else sections.splice(findIndex(site, "add_section", pos.after) + 1, 0, section);
  return { ...site, sections };
}

export function removeSection(site: SiteSchema, args: ArgsOf<"remove_section">): SiteSchema {
  findIndex(site, "remove_section", args.sectionId);
  return { ...site, sections: site.sections.filter((s) => s.id !== args.sectionId) };
}

export function moveSection(site: SiteSchema, args: ArgsOf<"move_section">): SiteSchema {
  const from = findIndex(site, "move_section", args.sectionId);
  const to = args.direction === "up" ? from - 1 : from + 1;
  if (to < 0 || to >= site.sections.length) {
    throw new OperationError("move_section", `Section "${args.sectionId}" is already at the ${args.direction === "up" ? "top" : "bottom"}`);
  }
  const sections = site.sections.slice();
  [sections[from], sections[to]] = [sections[to], sections[from]];
  return { ...site, sections };
}

export function updateSectionProps(site: SiteSchema, args: ArgsOf<"update_section_props">): SiteSchema {
  const index = findIndex(site, "update_section_props", args.sectionId);
  const section = site.sections[index];
  checkPropKeys("update_section_props", section.type, args.props);

  const merged: Record<string, unknown> = { ...section.props };
  for (const [key, value] of Object.entries(args.props)) {
    if (value === null) delete merged[key];
    else merged[key] = value;
  }
  const parsed = SECTION_PROPS[section.type].safeParse(merged);
  if (!parsed.success) {
    throw new OperationError("update_section_props", `Invalid ${section.type} props: ${formatIssues(parsed.error)}`);
  }
  return replaceSection(site, index, { ...section, props: parsed.data } as Section);
}

export function updateSectionStyle(site: SiteSchema, args: ArgsOf<"update_section_style">): SiteSchema {
  const index = findIndex(site, "update_section_style", args.sectionId);
  const section = site.sections[index];
  const style: Record<string, unknown> = { ...section.style };
  for (const [key, value] of Object.entries(args.style)) {
    if (value === undefined) continue;
    if (value === null) delete style[key];
    else style[key] = value;
  }
  return replaceSection(site, index, { ...section, style: style as SectionStyle });
}

/** Objects are shallow-merged into the existing item, so `{ price: "Rs 500" }` only changes the price. */
export function updateListItem(site: SiteSchema, args: ArgsOf<"update_list_item">): SiteSchema {
  const { list, withList } = getList(site, "update_list_item", args.sectionId, args.listKey);
  checkListIndex("update_list_item", list, args.index, args.listKey);
  const current = list[args.index];
  const next = list.slice();
  next[args.index] = isPlainObject(current) && isPlainObject(args.value) ? { ...current, ...args.value } : args.value;
  return withList(next);
}

export function addListItem(site: SiteSchema, args: ArgsOf<"add_list_item">): SiteSchema {
  const { list, withList } = getList(site, "add_list_item", args.sectionId, args.listKey);
  return withList([...list, args.value]);
}

export function removeListItem(site: SiteSchema, args: ArgsOf<"remove_list_item">): SiteSchema {
  const { list, withList } = getList(site, "remove_list_item", args.sectionId, args.listKey);
  checkListIndex("remove_list_item", list, args.index, args.listKey);
  return withList(list.filter((_, i) => i !== args.index));
}

export function setTheme(site: SiteSchema, args: ArgsOf<"set_theme">): SiteSchema {
  if (Object.keys(args).length === 0) throw new OperationError("set_theme", "Give at least one theme value to change");
  return { ...site, theme: { ...site.theme, ...args } };
}

export function renameSite(site: SiteSchema, args: ArgsOf<"rename_site">): SiteSchema {
  return { ...site, name: args.name };
}

export function setSectionHidden(site: SiteSchema, args: ArgsOf<"set_section_hidden">): SiteSchema {
  const index = findIndex(site, "set_section_hidden", args.sectionId);
  const section = { ...site.sections[index] };
  if (args.hidden) section.hidden = true;
  else delete section.hidden;
  return replaceSection(site, index, section);
}

export function moveSectionTo(site: SiteSchema, args: ArgsOf<"move_section_to">): SiteSchema {
  const from = findIndex(site, "move_section_to", args.sectionId);
  if (args.index >= site.sections.length) {
    throw new OperationError("move_section_to", `Index ${args.index} is out of range: the site has ${site.sections.length} section(s) (0-based)`);
  }
  const sections = site.sections.slice();
  const [moved] = sections.splice(from, 1);
  sections.splice(args.index, 0, moved);
  return { ...site, sections };
}

/** Insert a copy of a section (new id) right after the original. */
export function duplicateSection(site: SiteSchema, args: ArgsOf<"duplicate_section">): SiteSchema {
  const index = findIndex(site, "duplicate_section", args.sectionId);
  const copy = { ...structuredClone(site.sections[index]), id: newSectionId() };
  const sections = site.sections.slice();
  sections.splice(index + 1, 0, copy);
  return { ...site, sections };
}

export function setMenuOrdering(site: SiteSchema, args: ArgsOf<"set_menu_ordering">): SiteSchema {
  const index = findIndex(site, "set_menu_ordering", args.sectionId);
  const section = site.sections[index];
  if (section.type !== "menu") throw new OperationError("set_menu_ordering", `Section ${args.sectionId} is a ${section.type}, not a menu`);
  const items = section.props.items.map(({ orderable: _old, ...item }) => {
    void _old;
    return args.orderable ? { ...item, orderable: true } : item;
  });
  const sections = site.sections.slice();
  sections[index] = { ...section, props: { ...section.props, items } };
  return { ...site, sections };
}

export function setSiteLanguage(site: SiteSchema, args: ArgsOf<"set_site_language">): SiteSchema {
  const { language: _old, ...rest } = site;
  void _old;
  return args.language === "en" ? rest : { ...rest, language: args.language };
}

const HANDLERS: { [N in OperationName]: (site: SiteSchema, args: ArgsOf<N>) => SiteSchema } = {
  create_site: createSite,
  add_section: addSection,
  remove_section: removeSection,
  move_section: moveSection,
  update_section_props: updateSectionProps,
  update_section_style: updateSectionStyle,
  update_list_item: updateListItem,
  add_list_item: addListItem,
  remove_list_item: removeListItem,
  set_theme: setTheme,
  rename_site: renameSite,
  set_section_hidden: setSectionHidden,
  move_section_to: moveSectionTo,
  set_site_language: setSiteLanguage,
  duplicate_section: duplicateSection,
  set_menu_ordering: setMenuOrdering,
};

/* ------------------------------------------------------------------ */
/* Entry points                                                        */
/* ------------------------------------------------------------------ */

/**
 * Validate an untrusted operation (e.g. an AI tool call), apply it, then validate the whole site.
 * Returns the new site, or throws OperationError (the input site is never modified).
 */
export function applyOperation(site: SiteSchema, raw: unknown): SiteSchema {
  const opName = isPlainObject(raw) && typeof raw.op === "string" ? raw.op : "operation";
  if (isPlainObject(raw) && typeof raw.op === "string" && !(raw.op in OPERATION_ARGS)) {
    throw new OperationError(opName, `Unknown operation. Valid: ${OPERATION_NAMES.join(", ")}`);
  }
  const op = OperationSchema.safeParse(raw);
  if (!op.success) throw new OperationError(opName, `Invalid arguments: ${formatIssues(op.error)}`);

  const handler = HANDLERS[op.data.op] as (site: SiteSchema, args: unknown) => SiteSchema;
  const next = handler(site, op.data.args);

  const valid = SiteSchemaZod.safeParse(next);
  if (!valid.success) throw new OperationError(op.data.op, `Result is not a valid site: ${formatIssues(valid.error)}`);
  return valid.data;
}

/** Apply a batch in order. All-or-nothing: the first failure throws and nothing is applied. */
export function applyOperations(site: SiteSchema, ops: readonly unknown[]): SiteSchema {
  return ops.reduce<SiteSchema>((current, op, i) => {
    try {
      return applyOperation(current, op);
    } catch (err) {
      if (err instanceof OperationError && ops.length > 1) {
        throw new OperationError(err.op, `${err.message.slice(err.op.length + 2)} (operation ${i + 1} of ${ops.length})`);
      }
      throw err;
    }
  }, site);
}
