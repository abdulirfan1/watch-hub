import { Link } from "react-router-dom";
import { ArrowRight, Waves, Gem, Globe2, Timer, Compass } from "lucide-react";
import { SearchBar } from "../components/SearchBar";
import { WatchCard } from "../components/WatchCard";
import { watchSummaries, getBrands, getByTag, searchWatches } from "../data";
import heroArtwork from "../assets/watch-movement.webp";

const FEATURED_IDS = [
  "rolex-submariner-116610ln",
  "omega-speedmaster-professional-31130423001005",
  "grand-seiko-sbga211",
  "rolex-gmt-master-ii-116710blnr",
  "tudor-black-bay-58-79030n",
  "grand-seiko-slgh005",
];

const featuredWatches = FEATURED_IDS
  .map((id) => watchSummaries.find((watch) => watch.id === id))
  .filter((watch) => watch !== undefined);

const brands = getBrands();
const popularBrands = ["rolex", "omega", "tudor", "grand-seiko", "seiko"]
  .map((slug) => brands.find((brand) => brand.brandSlug === slug))
  .filter((brand) => brand !== undefined);

const referenceCount = watchSummaries.filter((watch) => !watch.isVariant).length;
const modelCount = new Set(watchSummaries.map((watch) => `${watch.brandSlug}/${watch.modelSlug}`)).size;

const categories = [
  { tag: "dive", name: "Dive", Icon: Waves },
  { tag: "dress", name: "Dress", Icon: Gem },
  { tag: "gmt", name: "GMT", Icon: Globe2 },
  { tag: "chronograph", name: "Chronograph", Icon: Timer },
  { tag: "field", name: "Field", Icon: Compass },
].map((category) => ({ ...category, count: getByTag(category.tag).length }))
  .filter((category) => category.count > 0);

const numberFormat = new Intl.NumberFormat("en");

function findSuggestions(query: string) {
  return query.trim().length >= 2 ? searchWatches(query).slice(0, 5) : [];
}

export default function HomePage() {
  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-art" aria-hidden="true">
          <img src={heroArtwork} alt="" fetchPriority="high" />
        </div>
        <div className="shell hero-inner">
          <p className="eyebrow hero-kicker">The watch reference library</p>
          <h1 id="hero-title">Every watch has<br className="hero-break" /> <em>a reference.</em></h1>
          <p className="hero-description">
            Explore watch references, technical specifications, and historical retail prices across the world’s watchmakers.
          </p>
          <div className="hero-search">
            <SearchBar findSuggestions={findSuggestions} />
          </div>
          <dl className="hero-stats">
            <div><dt>References</dt><dd>{numberFormat.format(referenceCount)}</dd></div>
            <div><dt>Brands</dt><dd>{numberFormat.format(brands.length)}</dd></div>
            <div><dt>Model families</dt><dd>{numberFormat.format(modelCount)}</dd></div>
          </dl>
        </div>
      </section>

      <section className="brand-strip" aria-labelledby="popular-brands">
        <div className="shell brand-strip-inner">
          <h2 id="popular-brands" className="eyebrow">Popular brands</h2>
          <ul>
            {popularBrands.map((brand) => (
              <li key={brand.brandSlug}><Link to={`/${brand.brandSlug}`}>{brand.brand}</Link></li>
            ))}
          </ul>
          <Link to="/brands" className="text-link">All brands <ArrowRight size={16} aria-hidden /></Link>
        </div>
      </section>

      <div className="shell home-content">
        <section aria-labelledby="browse-by-type">
          <div className="section-heading">
            <h2 id="browse-by-type">Browse by type</h2>
          </div>
          <ul className="category-grid">
            {categories.map(({ tag, name, Icon, count }) => (
              <li key={tag}>
                <Link className="category-link" to={`/search?tag=${tag}`}>
                  <Icon size={22} strokeWidth={1.55} aria-hidden />
                  <span>{name}</span>
                  <span className="category-count">{count} {count === 1 ? "match" : "matches"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="featured-references">
          <div className="section-heading">
            <h2 id="featured-references">Featured references</h2>
            <Link to="/search" className="text-link">Search the catalog <ArrowRight size={16} aria-hidden /></Link>
          </div>
          <div className="watch-grid">
            {featuredWatches.map((watch) => <WatchCard key={watch.id} watch={watch} heading="h3" />)}
          </div>
        </section>
      </div>
    </>
  );
}
