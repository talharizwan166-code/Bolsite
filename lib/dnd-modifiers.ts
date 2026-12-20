import type { Modifier } from "@dnd-kit/core";

/** Keep dragged rows on the vertical axis (same as @dnd-kit/modifiers, without the extra package). */
export const restrictToVerticalAxis: Modifier = ({ transform }) => ({ ...transform, x: 0 });
