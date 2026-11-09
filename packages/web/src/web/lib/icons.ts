import {
  Flag, Shield, AlertTriangle, Monitor, BookOpen, Users, ChefHat, Flame, Leaf, Coffee, Star, Award, DoorOpen, Lock, Book, type LucideIcon,
} from "lucide-react";

export const ICONS: Record<string, LucideIcon> = {
  flag: Flag, shield: Shield, alert: AlertTriangle, monitor: Monitor, book: BookOpen, users: Users, chef: ChefHat,
  flame: Flame, leaf: Leaf, cup: Coffee, star: Star, award: Award, door: DoorOpen, lock: Lock,
};
export const iconFor = (k: string | null | undefined): LucideIcon => (k && ICONS[k]) || Book;
export const ICON_KEYS = Object.keys(ICONS);
