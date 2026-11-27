import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { getBrands } from "../data";
import { PageHeader } from "../components/PageHeader";

const brands = getBrands();

export default function BrandsPage() {
  return (
    <div className="shell interior">
      <PageHeader title="Browse brands" subtitle={`${brands.length} watchmakers in the catalog`} />
      <ul className="brand-index">
        {brands.map((brand) => (
          <li key={brand.brandSlug}>
            <Link to={`/${brand.brandSlug}`}>
              <div>
                <span className="brand-index-name">{brand.brand}</span>
                <span className="muted">{brand.count} {brand.count === 1 ? "reference" : "references"}</span>
              </div>
              <ArrowUpRight size={18} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
