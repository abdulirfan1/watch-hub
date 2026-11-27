import { useParams, Link } from "react-router-dom";
import { getByReference, getVariants, watchSummaries, watches } from "../data";
import { NotFound } from "../components/NotFound";
import { Breadcrumb } from "../components/Breadcrumb";
import { WatchSpecsGrid } from "../components/WatchSpecsGrid";
import { MSRPBlock } from "../components/MSRPBlock";
import { OutboundLinks } from "../components/OutboundLinks";
import { VariantList } from "../components/VariantList";
import { TagList } from "../components/TagList";
import { WatchVisual } from "../components/WatchVisual";
import { CopyReference } from "../components/CopyReference";
import { ProductionStatus } from "../components/ProductionStatus";
import { getWatchPath } from "../utils/watchUtils";

export default function WatchDetailPage() {
  const { brandSlug, modelSlug, ref, variantSlug } = useParams();
  if (!brandSlug || !modelSlug || !ref) return <NotFound />;

  const watch = variantSlug
    ? watches.find((entry) => entry.brandSlug === brandSlug && entry.modelSlug === modelSlug
      && entry.referenceSlug === ref && entry.isVariant && entry.variantSlug === variantSlug)
    : getByReference(brandSlug, modelSlug, ref);

  if (!watch) return <NotFound />;

  const familyRef = watch.parentReferenceSlug ?? ref;
  const base = watch.isVariant ? getByReference(brandSlug, modelSlug, familyRef) : watch;
  const baseSummary = watchSummaries.find((summary) => summary.id === base?.id);
  const variants = getVariants(brandSlug, modelSlug, familyRef);

  return (
    <article className="shell interior detail-page">
      <Breadcrumb crumbs={[
        { label: "Brands", to: "/brands" },
        { label: watch.brand, to: `/${brandSlug}` },
        { label: watch.model, to: `/${brandSlug}/${modelSlug}` },
        ...(watch.isVariant && base
          ? [{ label: base.reference, to: getWatchPath(base) }, { label: watch.variant ?? "Variant" }]
          : [{ label: watch.reference }]),
      ]} />

      <div className="detail-grid">
        <header className="detail-header">
          <Link className="eyebrow detail-brand" to={`/${brandSlug}`}>{watch.brand}</Link>
          <h1>{watch.model}</h1>
          {watch.nickname && <p className="detail-nickname">“{watch.nickname}”</p>}
          {watch.variant && <p className="detail-variant">{watch.variant}</p>}
          <div className="reference-line">
            <div>
              <p className="eyebrow">Reference number</p>
              <p className="detail-reference technical">{watch.reference}</p>
            </div>
            <CopyReference reference={watch.reference} />
          </div>
          <div className="detail-production">
            <ProductionStatus discontinued={watch.discontinued} />
            <span className="technical">{watch.productionYears}</span>
          </div>
          <TagList tags={watch.tags} />
        </header>

        <div className="detail-visual"><WatchVisual watch={watch} detail /></div>

        <div className="detail-main">
          <VariantList variants={baseSummary ? [baseSummary, ...variants] : variants} activeId={watch.id} />
          <WatchSpecsGrid specs={watch} />
          <MSRPBlock releaseMSRP={watch.releaseMSRP} finalMSRP={watch.finalMSRP} />
          {watch.notes && (
            <section className="detail-section">
              <h2>Reference notes</h2>
              <p className="reference-notes">{watch.notes}</p>
            </section>
          )}
        </div>

        <aside className="detail-market" aria-labelledby="marketplaces">
          <h2 id="marketplaces">Find this watch</h2>
          <OutboundLinks links={watch.externalSearch} />
        </aside>
      </div>
    </article>
  );
}
