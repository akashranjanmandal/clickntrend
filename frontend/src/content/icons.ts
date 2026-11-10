import {
  Cake, Gem, Home, HeartHandshake, PartyPopper, Flame, Snowflake, Sparkles, BookOpen, Palette, Sun, Moon, Gift,
  Users, User, Baby, Briefcase, Coffee, Magnet, Mouse, Sofa, Sticker, ShoppingBag, Flower2, Feather, Crown, Star,
  Heart, Award, Lamp, Leaf, Smile, Package, GraduationCap, Music, Camera, Plane, Dog, type LucideIcon,
} from 'lucide-react';

/** Line icons the admin can choose for occasions and recipients (name → icon). No emoji anywhere. */
export const ICONS: Record<string, LucideIcon> = {
  gift: Gift, cake: Cake, gem: Gem, crown: Crown, home: Home, 'heart-handshake': HeartHandshake, award: Award,
  party: PartyPopper, flower: Flower2, flame: Flame, lamp: Lamp, snowflake: Snowflake, sparkles: Sparkles,
  book: BookOpen, heart: Heart, palette: Palette, sun: Sun, moon: Moon, leaf: Leaf, star: Star,
  user: User, users: Users, baby: Baby, smile: Smile, briefcase: Briefcase, graduation: GraduationCap,
  music: Music, camera: Camera, plane: Plane, pet: Dog, feather: Feather, package: Package,
};
export const iconFor = (name?: string | null, fallback: LucideIcon = Gift): LucideIcon => (name && ICONS[name]) || fallback;

const CATEGORY: [RegExp, LucideIcon][] = [
  [/mug|cup/i, Coffee], [/magnet/i, Magnet], [/mouse/i, Mouse], [/pillow|cushion/i, Sofa], [/sticker/i, Sticker],
  [/tote|bag/i, ShoppingBag], [/frame|photo/i, Camera], [/combo|hamper/i, Package],
];
export const categoryIcon = (name: string): LucideIcon => CATEGORY.find(([re]) => re.test(name))?.[1] || Gift;

/** An icon chosen by name in the admin (e.g. "Gift", "heart-handshake"), from the shop's own icon set */
export const iconByName = (name?: string | null): LucideIcon | null => {
  if (!name) return null;
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z]/g, '');
  const hit = Object.entries(ICONS).find(([k]) => norm(k) === norm(name));
  return hit ? hit[1] : null;
};
