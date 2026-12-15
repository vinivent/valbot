import type { Skin } from "./content.ts";
import { ITEM_TYPES, type Offer, type Storefront } from "./riot/api.ts";

const VP = "85ad13f7-3d1b-5128-9eb2-7cd8ee0b5741";
const KC = "85ca954a-41f2-ce94-9b45-8ca3dd39a00d";

export type StoreItem = {
  skinUuid: string | null;
  name: string;
  weapon: string | null;
  rarity: string | null;
  icon: string | null;
  price: number | null;
  favorite: boolean;
};
export type NightItem = StoreItem & { discountPercent: number; discountedPrice: number | null };
export type BundleView = {
  uuid: string;
  price: number | null;
  basePrice: number | null;
  discountPercent: number;
  endsInSeconds: number;
  skins: StoreItem[];
  otherItems: number;
};
export type AccessoryOffer = { type: string; itemId: string; quantity: number; price: number | null };
export type StoreView = {
  bundles: BundleView[];
  accessories: AccessoryOffer[] | null;
  accessoriesEndInSeconds: number | null;
  daily: StoreItem[];
  dailyResetsInSeconds: number;
  nightMarket: NightItem[] | null;
  nightMarketEndsInSeconds: number | null;
  favoritesFound: string[];
  text: string;
};

export function formatDuration(seconds: number): string {
  const d = Math.floor(seconds / 86_400);
  const h = Math.floor((seconds % 86_400) / 3_600);
  const m = Math.floor((seconds % 3_600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}min`;
  return `${m}min`;
}

const vp = (n: number | null) => (n === null ? "? VP" : `${n.toLocaleString("pt-BR")} VP`);

function toItem(offer: Offer, skinsByLevel: Map<string, Skin>, favs: Set<string>): StoreItem {
  const levelUuid = offer.Rewards?.[0]?.ItemID ?? offer.OfferID;
  const skin = skinsByLevel.get(levelUuid);
  return {
    skinUuid: skin?.uuid ?? null,
    name: skin?.name ?? `Item desconhecido (${levelUuid})`,
    weapon: skin?.weapon ?? null,
    rarity: skin?.rarity ?? null,
    icon: skin?.icon ?? null,
    price: offer.Cost[VP] ?? null,
    favorite: skin ? favs.has(skin.uuid) : false,
  };
}

export function buildStoreView(sf: Storefront, skinsByLevel: Map<string, Skin>, favs: Set<string>): StoreView {
  const panel = sf.SkinsPanelLayout;
  const offers = panel.SingleItemStoreOffers ?? panel.SingleItemOffers.map((id) => ({ OfferID: id, Cost: {} }));
  const daily = offers.map((o) => toItem(o, skinsByLevel, favs));

  const bonus = sf.BonusStore;
  const nightMarket = bonus
    ? bonus.BonusStoreOffers.map((b) => ({
        ...toItem(b.Offer, skinsByLevel, favs),
        discountPercent: b.DiscountPercent,
        discountedPrice: b.DiscountCosts[VP] ?? null,
      }))
    : null;

  const featured = sf.FeaturedBundle?.Bundles ?? (sf.FeaturedBundle?.Bundle ? [sf.FeaturedBundle.Bundle] : []);
  const bundles: BundleView[] = featured.map((b) => {
    const skinItems = b.Items.filter((i) => i.Item.ItemTypeID === ITEM_TYPES.skinLevel);
    const sum = (key: "BasePrice" | "DiscountedPrice") => b.Items.reduce((total, i) => total + (i[key] ?? 0), 0);
    return {
      uuid: b.DataAssetID,
      price: b.TotalDiscountedCost?.[VP] ?? (sum("DiscountedPrice") || null),
      basePrice: b.TotalBaseCost?.[VP] ?? (sum("BasePrice") || null),
      discountPercent: Math.round((b.TotalDiscountPercent ?? 0) <= 1 ? (b.TotalDiscountPercent ?? 0) * 100 : (b.TotalDiscountPercent ?? 0)),
      endsInSeconds: b.DurationRemainingInSeconds,
      skins: skinItems.map((i) => toItem({ OfferID: i.Item.ItemID, Cost: { [VP]: i.DiscountedPrice } }, skinsByLevel, favs)),
      otherItems: b.Items.length - skinItems.length,
    };
  });

  const accessories =
    sf.AccessoryStore?.AccessoryStoreOffers.flatMap(({ Offer }) => {
      const reward = Offer.Rewards?.[0];
      return reward ? [{ type: reward.ItemTypeID, itemId: reward.ItemID, quantity: reward.Quantity, price: Offer.Cost[KC] ?? null }] : [];
    }) ?? null;

  const favoritesFound = [...daily, ...(nightMarket ?? [])].filter((i) => i.favorite).map((i) => i.name);
  const view = {
    bundles,
    accessories,
    accessoriesEndInSeconds: sf.AccessoryStore?.AccessoryStoreRemainingDurationInSeconds ?? null,
    daily,
    dailyResetsInSeconds: panel.SingleItemOffersRemainingDurationInSeconds,
    nightMarket,
    nightMarketEndsInSeconds: bonus?.BonusStoreRemainingDurationInSeconds ?? null,
    favoritesFound,
    text: "",
  };
  view.text = formatStore(view);
  return view;
}

export function formatStore(view: Omit<StoreView, "text">): string {
  const lines: string[] = [];
  if (view.favoritesFound.length) lines.push(`⭐ FAVORITA NA LOJA: ${view.favoritesFound.join(", ")}`, "");
  lines.push(`🛒 Loja do dia (vira em ${formatDuration(view.dailyResetsInSeconds)})`);
  for (const item of view.daily) lines.push(`• ${item.favorite ? "⭐ " : ""}${item.name}: ${vp(item.price)}`);
  if (view.nightMarket) {
    lines.push("", `🌙 Mercado Noturno (acaba em ${formatDuration(view.nightMarketEndsInSeconds ?? 0)})`);
    for (const item of view.nightMarket) {
      lines.push(`• ${item.favorite ? "⭐ " : ""}${item.name}: ${vp(item.discountedPrice)} (-${item.discountPercent}%, era ${vp(item.price)})`);
    }
  }
  return lines.join("\n");
}
