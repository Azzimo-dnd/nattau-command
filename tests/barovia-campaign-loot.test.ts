import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CampaignLootPicker } from "../components/daggerheart/CampaignLootPicker";
import { isLootCard, lootItem, lootOwner, parseLootPack } from "../lib/daggerheart/campaignLoot";
import {
  actionAvailable,
  collectDaggerheartActions,
  resetDaggerheartActionUses,
  resolveDaggerheartAction,
  type DaggerheartActionCharacter,
} from "../lib/daggerheart/actions";

// Synthetic examples only. The live pack is kept outside the public repository.
const card = {
  id: "sample-lantern", name: "Travel Lantern",
  flavor: "A copper lantern.", ability: "Glow", rules: "Light the way.",
};
const pack = { title: "Test pack", items: [card] };
const draft = { id: "a", name: "Ash", player_id: "one", inventory: [] };
const saved = { ...draft, inventory: [lootItem(card)] };

test("pack data is validated and cannot supply executable sheet behavior", () => {
  for (const json of [undefined, "", "null", "{", "[]", "a".repeat(65537)]) {
    assert.equal(parseLootPack(json), null);
  }
  for (const items of [
    [], [null], [card, card],
    [{ ...card, id: "x!" }], [{ ...card, rules: " " }], [{ ...card, name: 5 }],
  ]) {
    assert.equal(parseLootPack(JSON.stringify({ ...pack, items })), null);
  }
  const untrusted = { ...card, actions: [{ consume_quantity: 1 }], effects: [{ stat: "hp_max" }], notes: "GM only" };
  assert.deepEqual(parseLootPack(JSON.stringify({ ...pack, items: [untrusted] })), pack);
});

test("only the chosen English snapshot goes on the sheet, without a compendium link", () => {
  const item = lootItem(card);
  assert.equal(item.name, card.name);
  assert.equal(item.quantity, 1);
  assert.equal(item.tier, 1);
  assert.equal(item.category, "loot_item");
  assert.doesNotMatch(JSON.stringify(item), /compendium_id|notes/);
  assert.ok(item.details.includes(card.flavor));
  assert.ok(item.details.includes(card.rules));
  assert.ok(item.details.includes("Once per rest"));
  assert.notEqual(lootItem(card).instance_id, item.instance_id);
  assert.ok(isLootCard(item, card));
  assert.ok(!isLootCard({ slug: card.id, source_key: "core" }, card));
});

test("the roster reflects pending adds, saves, other holders, renames and removals", () => {
  assert.equal(lootOwner(card, draft, [draft]), null);
  assert.deepEqual(lootOwner(card, saved, [draft]), { name: "Ash", pending: true });
  assert.deepEqual(lootOwner(card, saved, [saved]), { name: "Ash", pending: false });
  const other = { ...saved, id: "b", name: "Birch", inventory: [{ ...saved.inventory[0], name: "Renamed" }] };
  assert.deepEqual(lootOwner(card, draft, [other, draft]), { name: "Birch", pending: false });
  assert.equal(lootOwner(card, draft, [saved]), null);
});

test("owned loot tracks one use through both rest resets without consumption or stat changes", () => {
  const character: DaggerheartActionCharacter = {
    weapons: [], armor: [], inventory: saved.inventory, special_resources: [], domain_cards: [],
    hope_current: 1, hope_max: 6, hp_current: 2, hp_max: 6, stress_current: 3, stress_max: 6,
    armor_slots_current: 1, armor_slots_max: 2,
  };
  const [source] = collectDaggerheartActions(character);
  assert.equal(source.collection, "inventory");
  assert.equal(source.active, true);
  const first = resolveDaggerheartAction(character, source);
  assert.ok(first.ok && first.patch);
  assert.equal(first.consume_quantity, undefined);
  const used = { ...character, ...first.patch };
  for (const key of ["hope_current", "hp_current", "stress_current", "armor_slots_current"] as const) {
    assert.equal(used[key], character[key]);
  }
  assert.equal(resolveDaggerheartAction(used, source).ok, false);
  for (const reset of ["rest", "long_rest", "scene", "session"] as const) {
    const effect_state = resetDaggerheartActionUses(used.effect_state, reset);
    assert.equal(actionAvailable({ ...used, effect_state }, source).ok, reset.endsWith("rest"));
  }
});

test("GM picker shows the item name and existing holder without preselection", () => {
  const props: ComponentProps<typeof CampaignLootPicker> = {
    initialPack: pack, draft, party: [draft, { ...saved, id: "b", name: "Birch" }],
    saving: false, onAdd() {}, onUndo() {},
  };
  const html = renderToStaticMarkup(createElement(CampaignLootPicker, props));
  assert.match(html, /Travel Lantern · Birch/);
  assert.match(html, /0 of 1 available/);
  assert.doesNotMatch(html, /Add to inventory/);
  const fallback = renderToStaticMarkup(createElement(CampaignLootPicker, { ...props, initialPack: null }));
  assert.match(fallback, /type="file"/);
  assert.doesNotMatch(fallback, /Travel Lantern/);
});

test("the private pack is only loaded by the protected Barovia GM route", () => {
  const manager = readFileSync("app/campaigns/barovia/characters/manage/page.tsx", "utf8");
  assert.match(manager, /requireCampaignMembership\("barovia"\)[\s\S]*membership.role !== "dm"[\s\S]*redirect\([\s\S]*process.env.BAROVIA_GM_LOOT_PACK/);
  assert.doesNotMatch(readFileSync("app/campaigns/barovia/characters/page.tsx", "utf8"), /lootPack|BAROVIA_GM_LOOT_PACK/);
});
