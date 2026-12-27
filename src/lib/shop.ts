// Elmas (premium para, yalnızca oynayarak kazanılır) ve mağaza.
import { useEffect, useSyncExternalStore } from 'react';
import { loadJSON, saveJSON } from './storage';

export type Kind = 'skin' | 'theme' | 'anim';
export const ITEMS = [
  { id: 'gem', kind: 'skin', name: 'Mücevher', price: 0 },
  { id: 'candy', kind: 'skin', name: 'Şeker', price: 40 },
  { id: 'neon', kind: 'skin', name: 'Neon', price: 80 },
  { id: 'saray', kind: 'theme', name: 'Saray', price: 0 },
  { id: 'okyanus', kind: 'theme', name: 'Okyanus', price: 50 },
  { id: 'orman', kind: 'theme', name: 'Orman', price: 90 },
  { id: 'fade', kind: 'anim', name: 'Solma', price: 0 },
  { id: 'burst', kind: 'anim', name: 'Patlama', price: 60 },
  { id: 'spin', kind: 'anim', name: 'Kasırga', price: 100 },
] as const;
export type Item = (typeof ITEMS)[number];

export const THEMES: Record<string, { bg: string; board: string; accent: string; light: string; dark: string; tile0: string; tile1: string }> = {
  okyanus: { bg: '#06202e', board: '#0b3347', accent: '#4fd1e0', light: '#d6f1f5', dark: '#2f7f99', tile0: '#14506a', tile1: '#1b6280' },
  orman: { bg: '#0e1f14', board: '#19331f', accent: '#9fd36b', light: '#e9efd2', dark: '#5f8a4a', tile0: '#2f5a32', tile1: '#3a6b3b' },
};

type Shop = { gems: number; owned: string[]; skin: string; theme: string; anim: string };
const START: Shop = { gems: 0, owned: [], skin: 'gem', theme: 'saray', anim: 'fade' };

let shop = START;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const load = () =>
  (loading ??= loadJSON<Partial<Shop>>('shop:v1', {}).then((s) => set({ ...START, ...s }, false)));
function set(next: Shop, save = true) {
  shop = next;
  if (save) saveJSON('shop:v1', shop);
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function useShop() {
  useEffect(() => void load(), []);
  return useSyncExternalStore(subscribe, () => shop, () => START);
}

export const addGems = (n: number) => load().then(() => set({ ...shop, gems: shop.gems + n }));

export const isOwned = (s: Shop, item: Item) => item.price === 0 || s.owned.includes(item.id);

/** Sahipse kuşanır; değilse elmas yetiyorsa satın alıp kuşanır. */
export function buyOrEquip(item: Item) {
  const owned = isOwned(shop, item);
  if (!owned && shop.gems < item.price) return false;
  set({
    ...shop,
    gems: owned ? shop.gems : shop.gems - item.price,
    owned: owned ? shop.owned : [...shop.owned, item.id],
    [item.kind]: item.id,
  });
  return true;
}
