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
  { id: 'fade', kind: 'anim', name: 'Parlama', price: 0 },
  { id: 'burst', kind: 'anim', name: 'Patlama', price: 60 },
  { id: 'spin', kind: 'anim', name: 'Kasırga', price: 100 },
  { id: 'glass', kind: 'skin', name: 'Cam', price: 100 },
  { id: 'pixel', kind: 'skin', name: 'Piksel', price: 120 },
  { id: 'gold', kind: 'skin', name: 'Altın Çerçeve', price: 180 },
  { id: 'gunbatimi', kind: 'theme', name: 'Gün Batımı', price: 70 },
  { id: 'buz', kind: 'theme', name: 'Buz', price: 80 },
  { id: 'lav', kind: 'theme', name: 'Lav', price: 100 },
  { id: 'sakura', kind: 'theme', name: 'Sakura', price: 110 },
  { id: 'uzay', kind: 'theme', name: 'Uzay', price: 130 },
  { id: 'kraliyet', kind: 'theme', name: 'Kraliyet', price: 160 },
  { id: 'rise', kind: 'anim', name: 'Balon', price: 70 },
  { id: 'fall', kind: 'anim', name: 'Çöküş', price: 80 },
  { id: 'flip', kind: 'anim', name: 'Takla', price: 90 },
  { id: 'shatter', kind: 'anim', name: 'Parçalanma', price: 140 },
] as const;
export type Item = (typeof ITEMS)[number];

export const THEMES: Record<string, { bg: string; board: string; accent: string; light: string; dark: string; tile0: string; tile1: string }> = {
  gunbatimi: { bg: '#2a1020', board: '#3f1a2c', accent: '#ff9e57', light: '#ffe3c2', dark: '#b45a5a', tile0: '#6e2f45', tile1: '#7f3a4f' },
  buz: { bg: '#0c1a2b', board: '#142a40', accent: '#a8e6ff', light: '#eef8ff', dark: '#6f9fc4', tile0: '#2c4f70', tile1: '#355d82' },
  lav: { bg: '#1a0806', board: '#2b0f0a', accent: '#ff5a2c', light: '#f3c9a8', dark: '#8c2f1c', tile0: '#5a2015', tile1: '#6b281a' },
  sakura: { bg: '#24121d', board: '#391c2d', accent: '#ff9ec7', light: '#ffe6f0', dark: '#c4688f', tile0: '#6d3553', tile1: '#7c3f60' },
  uzay: { bg: '#05060f', board: '#0d1024', accent: '#8f7bff', light: '#cfd0f5', dark: '#4a4a8c', tile0: '#232650', tile1: '#2c3062' },
  kraliyet: { bg: '#140d24', board: '#221640', accent: '#ffcf4a', light: '#f4e7c3', dark: '#6b4aa0', tile0: '#3c2868', tile1: '#493279' },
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

const gainListeners = new Set<(n: number) => void>();
export const onGemGain = (l: (n: number) => void) => {
  gainListeners.add(l);
  return () => void gainListeners.delete(l);
};

export const addGems = (n: number) =>
  load().then(() => {
    set({ ...shop, gems: shop.gems + n });
    gainListeners.forEach((l) => l(n));
  });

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
