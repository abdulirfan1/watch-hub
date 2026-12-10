declare module "virtual:watch-index" {
  const index: import("./catalog-index").IndexRow[];
  export default index;
}

declare module "virtual:watch-brands" {
  const loaders: Record<string, () => Promise<{ default: import("../types").Watch[] }>>;
  export default loaders;
}
