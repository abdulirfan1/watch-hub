import { lazy } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Layout from "./components/Layout";
import HomePage from "./pages/HomePage";
import { NotFound } from "./components/NotFound";

const ContributePhotosPage = lazy(() => import("./pages/ContributePhotosPage"));
const SearchPage = lazy(() => import("./pages/SearchPage"));
const BrandsPage = lazy(() => import("./pages/BrandsPage"));
const BrandPage = lazy(() => import("./pages/BrandPage"));
const ModelPage = lazy(() => import("./pages/ModelPage"));
const WatchDetailPage = lazy(() => import("./pages/WatchDetailPage"));

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="contribute-photos" element={<ContributePhotosPage />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="brands" element={<BrandsPage />} />
          <Route path=":brandSlug" element={<BrandPage />} />
          <Route path=":brandSlug/:modelSlug" element={<ModelPage />} />
          <Route path=":brandSlug/:modelSlug/:ref" element={<WatchDetailPage />} />
          <Route path=":brandSlug/:modelSlug/:ref/:variantSlug" element={<WatchDetailPage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
