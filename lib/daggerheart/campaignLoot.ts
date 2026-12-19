import type { DaggerheartAction } from "./actions";

export type LootCard = {
  id: string;
  name: string;
  flavor: string;
  ability: string;
  rules: string;
};

export type LootPack = { title: string; items: LootCard[] };

// Never copy arbitrary imported actions, effects or GM-only fields onto a sheet.
function textField(value: unknown, limit: number): string {
  return typeof value === "string" && value.length <= limit ? value.trim() : "";
}

export function parseLootPack(json: string | undefined): LootPack | null {
  if (!json || json.length > 65536) return null;
  try {
    const data = JSON.parse(json);
    const title = textField(data?.title, 100);
    if (!title || !Array.isArray(data.items) || !data.items.length || data.items.length > 40) {
      return null;
    }
    const ids = new Set<string>();
    const items: LootCard[] = [];
    for (const raw of data.items) {
      const item = {
        id: textField(raw?.id, 64),
        name: textField(raw?.name, 100),
        flavor: textField(raw?.flavor, 600),
        ability: textField(raw?.ability, 100),
        rules: textField(raw?.rules, 1500),
      };
      if (
        Object.values(item).some((value) => !value) ||
        !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(item.id) ||
        ids.has(item.id)
      ) return null;
      ids.add(item.id);
      items.push(item);
    }
    return { title, items };
  } catch {
    return null;
  }
}

const lootSource = "barovia-homebrew";

type LootRef = { source_key?: string; slug?: string };
export function isLootCard(item: LootRef, card: LootCard) {
  return item.source_key === lootSource && item.slug === card.id;
}

export function lootItem(card: LootCard) {
  const action: DaggerheartAction = {
    id: "use",
    label: card.ability,
    description: card.rules,
    scope: "owned",
    limit: { uses: 1, reset: "rest" },
  };
  return {
    instance_id: crypto.randomUUID(),
    category: "loot_item",
    source_key: lootSource,
    slug: card.id,
    name: card.name,
    details: `${card.flavor}\n\n${card.ability} · Once per rest\n${card.rules}`,
    tier: 1,
    quantity: 1,
    equipped: false,
    effects: [],
    actions: [action],
  };
}

export type LootSheet = {
  id: string;
  name: string;
  player_id: string | null;
  inventory: LootRef[];
};

// The open draft supersedes its saved copy, including removals and unsaved awards.
export function lootOwner(card: LootCard, draft: LootSheet, party: LootSheet[]) {
  const hasCard = (sheet: LootSheet) => sheet.inventory.some((item) => isLootCard(item, card));
  if (hasCard(draft)) {
    const saved = party.some((sheet) => sheet.id === draft.id && hasCard(sheet));
    return { name: draft.name, pending: !saved };
  }
  const owner = party.find((sheet) => sheet.id !== draft.id && hasCard(sheet));
  return owner ? { name: owner.name, pending: false } : null;
}
