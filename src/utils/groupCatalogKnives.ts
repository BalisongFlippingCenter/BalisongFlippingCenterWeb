interface GroupableKnife {
  name: string;
  makerName: string;
  makerSlug: string;
  family: string | null;
}

export type KnifeGroupEntry<K extends GroupableKnife> =
  | { kind: "family"; name: string; knives: K[] }
  | { kind: "knife"; name: string; knife: K };

export interface MakerKnifeGroup<K extends GroupableKnife> {
  makerSlug: string;
  makerName: string;
  count: number;
  entries: KnifeGroupEntry<K>[];
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

export const groupKnivesByMakerAndFamily = <K extends GroupableKnife>(knives: K[]): MakerKnifeGroup<K>[] => {
  const makers = new Map<string, MakerKnifeGroup<K>>();
  for (const knife of knives) {
    let maker = makers.get(knife.makerSlug);
    if (!maker) {
      maker = { makerSlug: knife.makerSlug, makerName: knife.makerName, count: 0, entries: [] };
      makers.set(knife.makerSlug, maker);
    }
    maker.count++;
    const family = knife.family?.trim();
    if (!family) {
      maker.entries.push({ kind: "knife", name: knife.name, knife });
      continue;
    }
    const existing = maker.entries.find((e) => e.kind === "family" && e.name.toLowerCase() === family.toLowerCase());
    if (existing?.kind === "family") existing.knives.push(knife);
    else maker.entries.push({ kind: "family", name: family, knives: [knife] });
  }
  for (const maker of makers.values()) {
    maker.entries.sort(byName);
    for (const entry of maker.entries) if (entry.kind === "family") entry.knives.sort(byName);
  }
  return [...makers.values()].sort((a, b) => a.makerName.localeCompare(b.makerName));
};

export const splitStandaloneAndFamilies = <K extends GroupableKnife>(entries: KnifeGroupEntry<K>[]) => ({
  standalone: entries
    .flatMap((e) => (e.kind === "knife" ? [e.knife] : e.knives.length === 1 ? e.knives : []))
    .sort(byName),
  families: entries.flatMap((e) => (e.kind === "family" && e.knives.length > 1 ? [e] : [])),
});
