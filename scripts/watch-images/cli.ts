import { parseArgs } from "node:util";
import { watches } from "../../src/data/watches";
import { byId, discover, discoverFamilies, discoverMajor, featured, priorityWatches } from "./discovery";
import type { Provider } from "./model";
import { brandTier } from "./priorities";
import { allProviders } from "./sources";

function help() {
  console.log(`Watch Hub image pipeline

npm run images:search -- --featured
npm run images:search -- --ref 116610LN
npm run images:search -- --ref rolex-daytona-116500ln-white-dial
npm run images:search -- --brand seiko
npm run images:search -- --all --sources commons-family --limit 15
npm run images:search -- --all --sources commons,openverse --limit 20
npm run images:search -- --featured --sources commons --refresh
npm run images:search -- --major --limit 75
npm run images:search -- --featured --contextual
npm run images:curate -- [--previews --limit 40]
npm run images:manufacturers
npm run images:review [-- --port 4175]
npm run images:publish
npm run images:report -- [--missing | --noncommercial | --brands | --failures]
npm run images:audit -- [--online]`);
}

async function main() {
  const { positionals, values } = parseArgs({
    args: process.argv.slice(2), allowPositionals: true,
    options: {
      ref: { type: "string" }, brand: { type: "string" }, featured: { type: "boolean" }, all: { type: "boolean" }, major: { type: "boolean" }, previews: { type: "boolean" }, sheets: { type: "boolean" },
      limit: { type: "string" }, sources: { type: "string" }, contextual: { type: "boolean" }, refresh: { type: "boolean" },
      port: { type: "string" }, missing: { type: "boolean" }, noncommercial: { type: "boolean" },
      brands: { type: "boolean" }, failures: { type: "boolean" }, online: { type: "boolean" }, help: { type: "boolean" },
    },
  });
  const [command] = positionals;
  if (values.help || !command) return help();
  switch (command) {
    case "search": {
      if ([values.ref, values.brand, values.featured, values.all, values.major].filter(Boolean).length !== 1) {
        throw new Error("Specify exactly one of --ref, --brand, --featured, --major, or --all");
      }
      const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
      const selected = values.ref ? (byId.has(values.ref) ? [byId.get(values.ref)!]
        : watches.filter((watch) => normalize(watch.reference) === normalize(values.ref!)))
        : values.brand ? watches.filter((watch) => normalize(watch.brandSlug) === normalize(values.brand!))
        : values.featured ? featured
        : [...featured, ...watches.filter((watch) => !featured.includes(watch))];
      if (!selected.length) throw new Error("No matching catalog entries");
      if (values.major && !values.sources && !values.contextual) {
        const limit = Number(values.limit ?? 75);
        if (!Number.isSafeInteger(limit) || limit < 1) throw new Error("--limit must be a positive integer");
        if (values.refresh) throw new Error("Use an individual reference and provider to retry with --refresh");
        return discoverMajor(selected, limit);
      }
      const providers = values.contextual ? ["commons"] as Provider[] : values.sources ? [...new Set(values.sources.split(","))] as Provider[]
        : values.all ? ["commons-family"] as Provider[] : allProviders.filter((provider) => provider !== "commons-family");
      if (providers.some((provider) => !allProviders.includes(provider))) throw new Error(`Sources: ${allProviders.join(", ")}`);
      const batchSize = Number(values.limit ?? (values.ref || values.featured ? selected.length : 15));
      if (!Number.isSafeInteger(batchSize) || batchSize < 1) throw new Error("--limit must be a positive integer");
      const options = { batchSize, refresh: values.refresh ?? false };
      if (providers.includes("commons-family")) await discoverFamilies(selected, options);
      const targeted = providers.filter((provider) => provider !== "commons-family");
      if (targeted.length) {
        const ordered = priorityWatches(selected);
        await discover(values.major ? ordered.filter((watch) => brandTier(watch.brandSlug) <= 2)
          .sort((a, b) => brandTier(a.brandSlug) - brandTier(b.brandSlug)) : ordered, targeted,
          { ...options, strictPriority: values.major, contextual: values.contextual });
      }
      break;
    }
    case "manufacturers": return (await import("./manufacturers")).prepareManufacturers();
    case "curate": {
      const { makeContactSheets, runCuration } = await import("./curation-run");
      return values.sheets ? console.log(`Prepared ${await makeContactSheets()} uninspected previews.`)
        : runCuration(values.previews ? Number(values.limit ?? 40) : undefined);
    }
    case "review": return (await import("./review-server")).startReview(Number(values.port ?? 4175));
    case "publish": return (await import("./publish")).publish();
    case "report": return (await import("./reports")).report(values);
    case "audit": return (await import("./reports")).audit(values.online ?? false);
    default: throw new Error(`Unknown image command: ${command}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
