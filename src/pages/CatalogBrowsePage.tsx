import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronLeft, faChevronRight, faMagnifyingGlass, faXmark } from "@fortawesome/free-solid-svg-icons";
import { searchKnivesCatalog, KnifeSummary } from "../api/catalogApi";
import { usePageMeta } from "../hooks/usePageMeta";
import { breadcrumbs } from "../utils/structuredData";
import { groupKnivesByMakerAndFamily, splitStandaloneAndFamilies } from "../utils/groupCatalogKnives";

const BG = "linear-gradient(to bottom, #0e0000 0%, #0b0000 40%, #080000 100%)";

const STATUS_FILTERS = [
  { value: "ALL",          label: "All" },
  { value: "ACTIVE",       label: "In production" },
  { value: "DISCONTINUED", label: "Discontinued" },
] as const;

type StatusFilter = (typeof STATUS_FILTERS)[number]["value"];

const KnifeTile = ({ knife }: { knife: KnifeSummary }) => {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => navigate(`/product-world/knife/${knife.slug}`)}
      className="flex items-center gap-3 px-3.5 py-3 rounded-xl border border-white/[0.07] bg-white/[0.03] hover:border-white/[0.16] hover:bg-white/[0.06] transition-all duration-150 text-left group min-w-0"
    >
      <div className="flex flex-col gap-0.5 min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`text-sm font-semibold truncate ${knife.hasActiveVersion ? "text-white/85" : "text-white/45"}`}>{knife.name}</span>
          {!knife.hasActiveVersion && (
            <span className="flex-shrink-0 text-[9px] font-medium uppercase tracking-wider text-gold/50 border border-gold/20 bg-gold/5 px-1.5 py-0.5 rounded-md leading-none">
              Discontinued
            </span>
          )}
        </div>
        <span className="text-white/35 text-[11px] truncate">
          {[knife.bladeStyleSummary, knife.priceRangeSummary].filter(Boolean).join(" · ")}
        </span>
      </div>
      <FontAwesomeIcon icon={faChevronRight} className="text-[10px] text-white/15 group-hover:text-white/40 transition-colors flex-shrink-0" />
    </button>
  );
};

const TileGrid = ({ knives }: { knives: KnifeSummary[] }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
    {knives.map((knife) => <KnifeTile key={knife.slug} knife={knife} />)}
  </div>
);

const CatalogBrowsePage = () => {
  const navigate = useNavigate();
  const [knives, setKnives] = useState<KnifeSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");

  usePageMeta({
    title: "Balisong Catalog",
    description: "Every balisong knife and trainer in the Balisong Flipping Center catalog, grouped by maker and model family.",
    noindex: loadFailed,
    structuredData: [breadcrumbs([["Product World", "/product-world"], ["Catalog", "/product-world/catalog"]])],
  });

  const load = () => {
    setIsLoading(true);
    setLoadFailed(false);
    searchKnivesCatalog()
      .then(setKnives)
      .catch(() => setLoadFailed(true))
      .finally(() => setIsLoading(false));
  };

  useEffect(load, []);

  const makerGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const visible = knives.filter((k) =>
      (status === "ALL" || (status === "ACTIVE") === k.hasActiveVersion) &&
      (!q || k.name.toLowerCase().includes(q) || k.makerName.toLowerCase().includes(q) || k.family?.toLowerCase().includes(q)),
    );
    return groupKnivesByMakerAndFamily(visible).map((maker) => ({ ...maker, ...splitStandaloneAndFamilies(maker.entries) }));
  }, [knives, query, status]);

  const makerCount = new Set(knives.map((k) => k.makerSlug)).size;
  const isFiltered = query.trim() !== "" || status !== "ALL";

  return (
    <div className="w-full min-h-screen text-white" style={{ background: BG }}>
      <div className="relative z-10 max-w-[1100px] mx-auto xsm:px-4 md:px-6 lg:px-8 xsm:pt-8 xsm:pb-28 md:pt-10 md:pb-20 flex flex-col gap-8">

        <button
          type="button"
          onClick={() => navigate("/product-world")}
          className="self-start inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-gold/25 text-white/70 hover:text-white hover:border-gold/50 text-sm font-medium transition-all duration-150"
          style={{ background: "rgba(0,0,0,0.35)" }}
        >
          <FontAwesomeIcon icon={faChevronLeft} className="text-xs" />
          Product World
        </button>

        <div className="flex flex-col gap-1">
          <span className="text-[10px] font-bold uppercase tracking-widest text-gold/60">Product World</span>
          <h1 className="text-white font-bold xsm:text-2xl md:text-3xl leading-tight">Balisong Catalog</h1>
          <p className="text-white/40 text-sm">
            {knives.length > 0
              ? `${knives.length} knives and trainers from ${makerCount} makers, grouped by maker and model family.`
              : "Every knife and trainer in the catalog, grouped by maker and model family."}
          </p>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-24">
            <div className="w-6 h-6 rounded-full border-2 border-gold/60 border-t-transparent animate-spin" />
          </div>
        ) : loadFailed ? (
          <div className="flex flex-col items-center justify-center py-24 gap-3">
            <p className="text-white/40 text-sm">Failed to load the catalog.</p>
            <button type="button" onClick={load} className="text-gold/70 text-xs hover:text-gold transition-colors duration-150">Try again</button>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-4">
              <div className="flex xsm:flex-col sm:flex-row gap-3">
                <div className="relative flex-1 flex items-center">
                  <FontAwesomeIcon icon={faMagnifyingGlass} className="absolute left-4 text-white/30 text-sm pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter by knife, family, or maker..."
                    className="w-full bg-[#120606] border border-gold/20 rounded-xl py-2.5 pl-10 pr-10 text-sm text-white placeholder-white/30 focus:outline-none focus:border-gold/45 transition-colors duration-150"
                  />
                  {query && (
                    <button type="button" aria-label="Clear filter" onClick={() => setQuery("")} className="absolute right-3.5 text-white/30 hover:text-white/70 transition-colors duration-150">
                      <FontAwesomeIcon icon={faXmark} />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {STATUS_FILTERS.map(({ value, label }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setStatus(value)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold border whitespace-nowrap transition-all duration-150 ${
                        status === value
                          ? "bg-gold/15 border-gold/35 text-gold"
                          : "bg-white/[0.03] border-white/[0.07] text-white/40 hover:text-white/65"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {makerGroups.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {makerGroups.map((maker) => (
                    <a
                      key={maker.makerSlug}
                      href={`#maker-${maker.makerSlug}`}
                      className="px-3 py-1.5 rounded-full text-xs border border-white/[0.08] bg-white/[0.03] text-white/55 hover:text-white/85 hover:border-white/[0.18] transition-all duration-150"
                    >
                      {maker.makerName} <span className="text-white/30">{maker.count}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>

            {makerGroups.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3">
                <p className="text-white/40 text-sm">No knives match.</p>
                {isFiltered && (
                  <button type="button" onClick={() => { setQuery(""); setStatus("ALL"); }} className="text-gold/70 text-xs hover:text-gold transition-colors duration-150">
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-10">
                {makerGroups.map((maker) => (
                  <section key={maker.makerSlug} id={`maker-${maker.makerSlug}`} className="flex flex-col gap-4 scroll-mt-24">
                    <div className="flex items-end justify-between gap-3 pb-2 border-b border-white/[0.07]">
                      <div className="flex items-baseline gap-2.5 min-w-0">
                        <h2 className="text-white font-bold text-lg truncate">{maker.makerName}</h2>
                        <span className="text-white/30 text-xs flex-shrink-0">{maker.count} {maker.count === 1 ? "knife" : "knives"}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate(`/product-world/maker/${maker.makerSlug}`)}
                        className="text-gold/60 text-xs font-medium hover:text-gold transition-colors duration-150 flex-shrink-0"
                      >
                        View maker →
                      </button>
                    </div>
                    {maker.standalone.length > 0 && <TileGrid knives={maker.standalone} />}
                    {maker.families.map((family) => (
                      <div key={family.name} className="flex flex-col gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-widest text-white/35">
                          {family.name} family · {family.knives.length}
                        </span>
                        <TileGrid knives={family.knives} />
                      </div>
                    ))}
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default CatalogBrowsePage;
