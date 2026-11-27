import { useParams } from "react-router-dom";
import { getByModelSlug } from "../data";
import { PageHeader } from "../components/PageHeader";
import { NotFound } from "../components/NotFound";
import { WatchCard } from "../components/WatchCard";
import { Breadcrumb } from "../components/Breadcrumb";

export default function ModelPage() {
  const { brandSlug, modelSlug } = useParams();
  if (!brandSlug || !modelSlug) return <NotFound />;

  const watches = getByModelSlug(brandSlug, modelSlug);
  if (watches.length === 0) return <NotFound />;

  const { brand, model } = watches[0];

  return (
    <div className="shell interior">
      <Breadcrumb crumbs={[{ label: "Brands", to: "/brands" }, { label: brand, to: `/${brandSlug}` }, { label: model }]} />
      <PageHeader title={model} subtitle={`${watches.length} ${watches.length === 1 ? "entry" : "entries"}`} />
      <div className="watch-grid">
        {watches.map((watch) => <WatchCard key={watch.id} watch={watch} />)}
      </div>
    </div>
  );
}
