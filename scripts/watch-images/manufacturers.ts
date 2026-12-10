import { resolve } from "node:path";
import { getWatchPath } from "../../src/utils/watchUtils";
import { byId } from "./discovery";
import { research, researchDate } from "./manufacturer-research";
import { brandTier } from "./priorities";
import { atomicWrite, readJson, workspace, writeJson } from "./storage";

const site = "https://abdulirfan1.github.io/watch-hub";
const directory = resolve(workspace, "manufacturer-outreach");

const outreachStatuses = ["Research pending", "Ready to contact", "Contacted"] as const;
const responseStatuses = ["No response recorded", "Awaiting response", "Permission granted", "Permission denied",
  "Additional information requested"] as const;

interface PermissionState {
  outreachStatus: typeof outreachStatuses[number];
  contactedAt: string | null;
  responseStatus: typeof responseStatuses[number];
  permissionScope: string | null;
  authorizedAssets: string[];
  attributionRequirements: string | null;
  restrictions: string | null;
  expiresOn: string | null;
}

export function prepareManufacturers() {
  const trackerPath = resolve(directory, "tracker.json");
  const previous = readJson<{ manufacturers: (PermissionState & { slug: string })[] }>(trackerPath, { manufacturers: [] });
  const existing = new Map(previous.manufacturers.map((row) => [row.slug, row]));
  const manufacturers = research.map((row, index) => {
    const catalog = [...byId.values()].filter((watch) => watch.brandSlug === row.slug);
    const links = row.references.map((reference) => {
      const watch = catalog.find((entry) => entry.reference === reference);
      if (!watch) throw new Error(`Unknown ${row.slug} reference ${reference}`);
      return `- ${watch.model} ${reference} — ${site}${getWatchPath(watch)}`;
    });
    const manufacturer = catalog[0].brand;
    const subject = `Permission to use ${manufacturer} reference photographs on Watch Hub`;
    const message = `Hello ${manufacturer} media team,

I maintain Watch Hub (${site}), an independent, noncommercial, free-to-access educational and informational watch reference site. It has no manufacturer affiliation and does not sell watches or operate a marketplace.

${row.request} The relevant pages are:

${links.join("\n")}

May Watch Hub have royalty-free, nonexclusive permission to host authorized copies on GitHub Pages, display them on permanent reference pages and as thumbnails in search and catalog listings, and resize and convert them for responsive web delivery? If you allow same-family representative use, we would label it explicitly and identify the pictured reference when known.

We can credit the photographer and manufacturer, link to your official site, and follow reasonable brand guidelines. Could you identify the approved files, credits, and any restrictions or expiry? If available, we would also welcome access to historical reference photography.

Thank you,
Watch Hub maintainer
`;
    const last = existing.get(row.slug);
    const state: PermissionState = last ? {
      outreachStatus: last.outreachStatus, contactedAt: last.contactedAt, responseStatus: last.responseStatus,
      permissionScope: last.permissionScope, authorizedAssets: last.authorizedAssets,
      attributionRequirements: last.attributionRequirements, restrictions: last.restrictions, expiresOn: last.expiresOn,
    } : {
      outreachStatus: "Ready to contact", contactedAt: null, responseStatus: "No response recorded",
      permissionScope: null, authorizedAssets: [], attributionRequirements: null, restrictions: null, expiresOn: null,
    };
    if (state.outreachStatus === "Contacted" && !state.contactedAt) {
      throw new Error(`Record the actual send date for ${manufacturer} before using Contacted.`);
    }
    const draft = `drafts/${String(index + 1).padStart(2, "0")}-${row.slug}.md`;
    atomicWrite(resolve(directory, draft), `# ${subject}\n\n${row.contact} · ${row.contactUrl}\n\n${message}`);
    return { priority: index + 1, tier: brandTier(row.slug), manufacturer, catalogEntries: catalog.length, ...row,
      ...state, subject, draft, message };
  });
  writeJson(trackerPath, { researchedOn: researchDate, outreachStatuses, responseStatuses, manufacturers });
  atomicWrite(resolve(directory, "README.md"), `# Manufacturer outreach\n\nResearch dated ${researchDate}. Update outreach and response fields in tracker.json after the relevant event. Check any direct email and access requirements before sending a draft.\n\n| Priority | Manufacturer | Entries | Official route | Media | Terms | Draft |\n| --- | --- | ---: | --- | --- | --- | --- |\n${manufacturers.map((row) =>
    `| ${row.priority} | ${row.manufacturer} | ${row.catalogEntries} | [${row.contact}](${row.contactUrl}) | [Portal or press material](${row.portal}) | [Terms or evidence](${row.termsUrl}) | [Draft](${row.draft}) |`).join("\n")}\n`);
  console.log(`Prepared ${manufacturers.length} manufacturer drafts and local tracker at ${directory}.`);
}
