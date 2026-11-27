import { useParams, Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { getByBrandSlug } from "../data";
import { PageHeader } from "../components/PageHeader";
import { NotFound } from "../components/NotFound";
import { WatchCard } from "../components/WatchCard";
import { Breadcrumb } from "../components/Breadcrumb";

export default function BrandPage() {
  const { brandSlug } = useParams();
  if (!brandSlug) return <NotFound />;

  const watches = getByBrandSlug(brandSlug);
  if (watches.length === 0) return <NotFound />;

  const brandName = watches[0].brand;
  const groups = new Map<string, typeof watches>();
  for (const watch of watches) {
    const group = groups.get(watch.modelSlug) ?? [];
    group.push(watch);
    groups.set(watch.modelSlug, group);
  }
  const modelGroups = Array.from(groups);

  return (
    <div className="shell interior">
      <Breadcrumb crumbs={[{ label: "Brands", to: "/brands" }, { label: brandName }]} />
      <PageHeader title={brandName} subtitle={`${modelGroups.length} model families · ${watches.length} references`} />
      <div className="model-groups">
        {modelGroups.map(([modelSlug, modelWatches]) => (
          <section key={modelSlug}>
            <div className="section-heading model-heading">
              <h2>{modelWatches[0].model}</h2>
              <Link className="text-link" to={`/${brandSlug}/${modelSlug}`}>View model <ArrowRight size={16} aria-hidden /></Link>
            </div>
            <div className="watch-grid">
              {modelWatches.map((watch) => <WatchCard key={watch.id} watch={watch} heading="h3" />)}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
