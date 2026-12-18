import {
  Award,
  Cake,
  Calendar,
  Camera,
  Car,
  Clock,
  Coffee,
  Dumbbell,
  Gift,
  GraduationCap,
  Heart,
  Leaf,
  MapPin,
  Phone,
  Scissors,
  ShieldCheck,
  ShoppingBag,
  Smile,
  Sparkles,
  Star,
  Truck,
  Users,
  Utensils,
  Wifi,
  Zap,
  type LucideIcon,
} from "lucide-react";

/** Curated icons the agent may use in feature lists. Keep in sync with the agent prompt. */
export const ICONS = {
  award: Award,
  cake: Cake,
  calendar: Calendar,
  camera: Camera,
  car: Car,
  clock: Clock,
  coffee: Coffee,
  dumbbell: Dumbbell,
  gift: Gift,
  "graduation-cap": GraduationCap,
  heart: Heart,
  leaf: Leaf,
  "map-pin": MapPin,
  phone: Phone,
  scissors: Scissors,
  "shield-check": ShieldCheck,
  "shopping-bag": ShoppingBag,
  smile: Smile,
  sparkles: Sparkles,
  star: Star,
  truck: Truck,
  users: Users,
  utensils: Utensils,
  wifi: Wifi,
  zap: Zap,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;
export const ICON_NAMES = Object.keys(ICONS) as IconName[];

/** Resolve an icon name ("Cake", "cake", "shield_check") to a component, falling back to Sparkles. */
export function getIcon(name: string): LucideIcon {
  const key = name
    .trim()
    .replace(/([a-z])([A-Z])/g, "$1-$2")
    .replace(/[_\s]+/g, "-")
    .toLowerCase();
  return (ICONS as Record<string, LucideIcon>)[key] ?? Sparkles;
}
