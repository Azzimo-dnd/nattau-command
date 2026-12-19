"use client";

import { useState } from "react";
import {
  lootOwner,
  parseLootPack,
  type LootCard,
  type LootPack,
  type LootSheet,
} from "@/lib/daggerheart/campaignLoot";

type Props = {
  initialPack: LootPack | null;
  draft: LootSheet;
  party: LootSheet[];
  saving: boolean;
  onAdd: (card: LootCard) => void;
  onUndo: (card: LootCard) => void;
};

export function CampaignLootPicker({ initialPack, ...props }: Props) {
  const [pack, setPack] = useState(initialPack);
  const [error, setError] = useState(false);

  return (
    <details className="group rounded-2xl border border-[#653443] bg-[#180e14]">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3">
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-black uppercase tracking-[0.18em] text-[#dc93a5]">
            Campaign loot
          </span>
          <span className="block break-words font-serif text-lg font-bold text-[#f0dfda]">
            {pack?.title ?? "Load a private pack"}
          </span>
        </span>
        <span aria-hidden className="text-[#d596a7] transition group-open:rotate-180">⌄</span>
      </summary>

      <div className="space-y-3 border-t border-[#472733] p-4">
        {pack ? (
          <LootChoices key={props.draft.id} pack={pack} {...props} />
        ) : (
          <label className="block text-sm text-[#dbc2cb]">
            Open the GM’s JSON file for this visit. Only the items you save go on a character sheet.
            <input
              type="file"
              accept=".json,application/json"
              className="mt-3 block w-full min-w-0 text-xs file:mr-3 file:rounded-lg file:bg-[#642139] file:px-3 file:py-2 file:text-sm file:text-white"
              onChange={async (event) => {
                const file = event.currentTarget.files?.[0];
                if (!file) return;
                event.currentTarget.value = "";
                try {
                  const next = file.size <= 65536 ? parseLootPack(await file.text()) : null;
                  setError(!next);
                  if (next) setPack(next);
                } catch {
                  setError(true);
                }
              }}
            />
            {error && <span role="alert" className="mt-2 block text-red-200">Choose a valid campaign loot pack up to 64 KB.</span>}
          </label>
        )}
      </div>
    </details>
  );
}

function LootChoices({
  pack, draft, party, saving, onAdd, onUndo,
}: Omit<Props, "initialPack"> & { pack: LootPack }) {
  const [selectedId, setSelectedId] = useState("");
  const choices = pack.items.map((card) => ({ card, owner: lootOwner(card, draft, party) }));
  const selected = choices.find(({ card }) => card.id === selectedId);
  const remaining = choices.filter(({ owner }) => !owner).length;
  const recipient = draft.id && draft.player_id && draft.name.trim();

  return (
    <>
      <label className="block">
        <span className="mb-1.5 flex flex-wrap justify-between gap-1 text-sm text-[#d9c3ca]">
          <span>Drawn card</span>
          <span className="tabular-nums">{remaining} of {choices.length} available</span>
        </span>
        <select
          aria-label="Drawn card"
          className="min-h-11 w-full min-w-0 rounded-xl border border-[#734454] bg-[#100a0e] px-3 text-sm text-[#f1e4e6]"
          value={selectedId}
          onChange={(event) => setSelectedId(event.target.value)}
          disabled={saving}
        >
          <option value="">Choose the card drawn…</option>
          {choices.map(({ card, owner }) => (
            <option key={card.id} value={card.id}>
              {card.name}{owner ? ` · ${owner.name}` : ""}
            </option>
          ))}
        </select>
      </label>
      {selected && (
        <article className="space-y-2 break-words border-l-2 border-[#b9536a] pl-3">
          <h3 className="font-serif text-xl font-bold text-[#f0dfda]">{selected.card.name}</h3>
          <p className="text-sm italic leading-5 text-[#c5acb4]">{selected.card.flavor}</p>
          <p className="text-sm font-bold text-[#ebb9c5]">{selected.card.ability} · Once per rest</p>
          <p className="text-sm leading-6 text-[#eadde1]">{selected.card.rules}</p>
        </article>
      )}
      <div role="status" className="flex flex-wrap items-center justify-between gap-3 text-sm text-[#d9c3ca]">
        {!recipient ? "Select a saved character assigned to a player." :
          selected?.owner?.pending ? (
            <>
              <span>Added to {recipient}’s draft. Choose <strong>Save changes</strong> to confirm.</span>
              <button type="button" className="min-h-10 px-2 font-semibold underline" disabled={saving} onClick={() => onUndo(selected.card)}>Undo</button>
            </>
          ) : selected?.owner ? (
            <span>Already in {selected.owner.name}’s inventory.</span>
          ) : selected ? (
            <>
              <span>Recipient <strong className="text-[#f6e4e9]">{recipient}</strong></span>
              <button
                type="button"
                className="min-h-11 rounded-xl border border-[#a8526c] bg-[#6b2438] px-4 py-2 font-bold text-[#f6e4e9] hover:bg-[#7a2a40] disabled:opacity-50"
                onClick={() => onAdd(selected.card)}
                disabled={saving}
              >
                Add to inventory
              </button>
            </>
          ) : <span>Choose a card for {recipient}. You can review it before saving.</span>}
      </div>
    </>
  );
}
