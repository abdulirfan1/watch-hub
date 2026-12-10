const tiers = [
  ["rolex", "omega", "tudor", "cartier", "patek-philippe", "audemars-piguet", "breitling", "tag-heuer", "iwc", "jaeger-lecoultre", "vacheron-constantin"],
  ["seiko", "grand-seiko", "citizen", "casio", "tissot", "hamilton", "longines", "orient", "bulova", "timex"],
  ["zenith", "panerai", "oris", "sinn", "rado", "nomos", "a-lange-shne", "blancpain", "breguet", "certina",
    "baume-mercier", "mido", "movado", "piaget", "hublot", "chopard", "girard-perregaux", "frederique-constant",
    "bell-ross", "glashutte-original", "parmigiani-fleurier", "montblanc", "bremont", "fortis", "squale",
    "doxa", "zodiac", "junghans", "union-glashutte", "maurice-lacroix", "ulysses-nardin", "jacob-co",
    "rogar-dubuis", "roger-dubuis", "urban-jurgensen", "ressence", "gerald-genta", "swarovski", "baltic"],
] as const;

const brandTiers = new Map<string, number>(tiers.flatMap((brands, index) => brands.map((brand) => [brand, index + 1] as const)));

export const brandTier = (slug: string) => brandTiers.get(slug) ?? 4;
