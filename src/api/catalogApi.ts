import axios from "axios";
import { axiosApiInstance } from "./axios";

const API_TIMEOUT_MS = 5000;
const SNAPSHOT_BASE = "/catalog-snapshot";

const isBackendUnavailable = (err: unknown) =>
  axios.isAxiosError(err) && (!err.response || err.response.status >= 500);

const loadSnapshot = async <T>(file: string): Promise<T> => {
  const res = await axios.get<T>(`${SNAPSHOT_BASE}/${file}`);
  if (typeof res.data !== "object" || res.data === null) throw new Error(`No catalog snapshot at ${file}`);
  return res.data;
};

const apiThenSnapshot = async <T>(
  apiPath: string,
  snapshotFile: string,
  { params, fromSnapshot = (data) => data }: { params?: Record<string, string>; fromSnapshot?: (data: T) => T } = {},
): Promise<T> => {
  try {
    const res = await axiosApiInstance.get<T>(apiPath, { params, timeout: API_TIMEOUT_MS });
    return res.data;
  } catch (err) {
    if (!isBackendUnavailable(err)) throw err;
    return loadSnapshot<T>(snapshotFile).then(fromSnapshot, () => { throw err; });
  }
};

export interface KnifeSummary {
  slug: string;
  name: string;
  makerName: string;
  makerSlug: string;
  family: string | null;
  bladeStyleSummary: string;
  handleMaterialSummary: string;
  priceRangeSummary: string | null;
  coverPhotoUrl: string | null;
  hasActiveVersion: boolean;
}

export interface KnifeVariant {
  variantSlug: string;
  type: "TRAINER" | "LIVE_BLADE";
  label: string;
  msrp: number | null;
  bladeStyle: string | null;
  bladeMaterial: string | null;
  imageUrl: string | null;
  trainerBlade: "STANDARD" | "FALSE_EDGE" | null;
}

export interface WhereToFind {
  label: string;
  url: string | null;
  type: string;
  note: string | null;
}

export interface KnifeVersion {
  versionSlug: string;
  versionLabel: string;
  discontinued: boolean;
  releaseYear: number | null;
  description: string | null;
  overallLength: number | null;
  weight: number | null;
  pivotSystem: string | null;
  latchType: string | null;
  pinSystem: string | null;
  hasModularBalance: boolean;
  balanceValue: string | null;
  handleConstruction: string | null;
  handleMaterial: string | null;
  handleFinish: string | null;
  variants: KnifeVariant[];
  whereToFind: WhereToFind[];
}

export interface KnifeDetail {
  slug: string;
  name: string;
  makerName: string;
  makerSlug: string;
  bladeStyleSummary: string;
  priceRangeSummary: string | null;
  coverPhotoUrl: string | null;
  description: string | null;
  versions: KnifeVersion[];
}

export interface MakerSummary {
  slug: string;
  name: string;
  country: string | null;
  logoUrl: string | null;
}

export interface MakerDetail {
  slug: string;
  name: string;
  country: string | null;
  knownFor: string | null;
  officialSiteUrl: string | null;
  logoUrl: string | null;
  foundedYear: number | null;
  instagramUrl: string | null;
  youtubeUrl: string | null;
  facebookUrl: string | null;
  twitterUrl: string | null;
  knives: KnifeSummary[];
}

export const searchKnivesCatalog = (search?: string) => {
  const term = search?.trim().toLowerCase();
  return apiThenSnapshot<KnifeSummary[]>("/catalog/any/knives", "knives.json", {
    params: search ? { search } : undefined,
    fromSnapshot: (knives) =>
      term ? knives.filter((k) => k.name.toLowerCase().includes(term) || k.makerName.toLowerCase().includes(term)) : knives,
  });
};

export const getKnifeCatalogDetail = (slug: string) =>
  apiThenSnapshot<KnifeDetail>(`/catalog/any/knives/${slug}`, `knives/${slug}.json`);

export const listMakersCatalog = () =>
  apiThenSnapshot<MakerSummary[]>("/catalog/any/makers", "makers.json");

export const getMakerCatalogDetail = (slug: string) =>
  apiThenSnapshot<MakerDetail>(`/catalog/any/makers/${slug}`, `makers/${slug}.json`);
