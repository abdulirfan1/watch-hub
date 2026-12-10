# Watch Hub

A reference-first watch research platform. Search and browse detailed technical specifications, historical pricing, and outbound marketplace links for watches across major brands.

## Stack

- **Vite** — build tool and dev server
- **React 18** with TypeScript (strict mode)
- **React Router v6** — client-side routing
- **Tailwind CSS v4** via `@tailwindcss/vite` plugin
- **Fuse.js** — fuzzy full-text search
- **lucide-react** — icons

## Running Locally

```bash
npm install
npm run dev
```

The dev server starts at `http://localhost:5173`.

To build for production:

```bash
npm run build
```

To preview the production build:

```bash
npm run preview
```

## Reference photographs

The image pipeline runs locally on Node.js 20.19+, 22.12+, or later supported releases. The default workflow uses public, no-key sources.

```bash
npm run images:search -- --featured
npm run images:search -- --ref 116610LN
npm run images:search -- --ref rolex-daytona-116500ln-white-dial
npm run images:search -- --brand certina
npm run images:search -- --all --sources commons-family --limit 15
npm run images:search -- --all --sources commons --limit 20
npm run images:review
```

Open the loopback URL printed by `images:review` (default `http://127.0.0.1:4175`). Choose a reference, load the photo preview, and inspect the original source and usage terms. Use source captions, reference markings, or product documentation to confirm identity. Approve an exact match for the selected reference and variant, or approve a clearly labeled representative photograph of a different reference in the same family. Record the pictured reference if known. The assignment form applies a reviewed image only to the references you select. The dashboard has brand, family, match, and license filters, match-quality sorting, brand progress, and keyboard shortcuts. You can also reject, flag incorrect identity, choose a primary photo, or submit a photograph with documented reuse permission.

```bash
npm run images:publish
npm run images:report
npm run images:report -- --missing
npm run images:report -- --noncommercial
npm run images:report -- --brands
npm run images:report -- --failures
npm run images:audit
npm run images:audit -- --online
npm run images:test
```

`images:publish` exports approved exact-reference and representative assignments with their attribution to `src/data/watch-images.json` and `public/watch-images/`. Review and publish are separate steps. Publish again after revoking or changing an approval, then build and deploy the updated files. The static site serves shared local renditions, prioritizes exact photos, and labels representative photos on listings and detail pages. Credits remain visible on reference pages. The build checks the manifest and its assets before bundling.

### Sources and batch options

- **[Wikimedia Commons](https://www.mediawiki.org/wiki/API:Imageinfo)** supplies original file records, image descriptions, and rights metadata. The family pass searches each brand and model family once, pages through results, and matches the original records to the selected catalog entries. The targeted pass searches reference formatting and selected alternate names and calibers. Imported photos linking to another source require a recorded file-level license review. The review screen links to the underlying upload when available.
- **[Openverse](https://docs.openverse.org/api/)** supplies leads. Supported records are checked at their originating repository. Other results can be inspected at the source and submitted manually with verified permission.
- **[Flickr](https://www.flickr.com/services/api/)** Creative Commons discovery uses source-filtered Openverse searches by default. An existing authorized `FLICKR_API_KEY` in the environment or local `.env` enables direct search and license checks. Flickr limits new keys to Pro accounts. For a Flickr-only lead, submit an independently supplied file and document its terms for permanent publication. Reviewed Commons copies can go through the Commons workflow.
- **[The Met](https://github.com/metmuseum/openaccess)** and **[The Cleveland Museum of Art](https://github.com/ClevelandMuseumArt/openaccess)** provide public-domain collections with per-record Open Access information. Their collections are most useful for historical pieces.
- **[Certina Press Library](https://press.certina.com/terms-and-conditions/?lang=eng)** supplies leads under editorial-only terms. A separate grant covering Watch Hub is required before approval. Use the manual form to submit the licensed file and document the permission. The [manufacturer permissions guide](docs/manufacturer-images.md) lists verified source terms and draft requests.

`--all` defaults to the paginated Commons family pass. It processes up to `--limit` model families and prioritizes homepage features and larger brands. A targeted pass with `--sources commons,openverse,flickr,met,cleveland,certina` limits the number of entries per batch. Both modes resume from provider checkpoints and skip completed work. Fresh responses are cached for seven days. Use `--refresh` to rerun a selected reference, family pass, or brand when a method changes. Provider throttling honors retry windows across runs. `WATCH_IMAGE_REQUEST_BUDGET` caps network requests per process (default 220).

The private queue, cache, and reviewed originals live in the ignored `.watch-images/` directory. Back up that directory to retain decisions and re-export reviewed originals. `WATCH_IMAGE_WORKSPACE` can point to a different local queue. If an interrupted process leaves a lock, the CLI identifies the stale lock to remove before retrying. Publication preserves previously exported assignments whose approval records are absent from the active local queue. The dashboard exposes pending and approved records separately, and the brand report distinguishes the family pass from targeted provider searches.

The online audit rechecks provider records for published photos. For manually documented rights, compare the saved evidence with the original grant. Review the noncommercial report before changing how the site is funded.

### Curating and approving photographs

```bash
npm run images:search -- --major --limit 75
npm run images:search -- --featured --contextual
npm run images:curate -- --previews --limit 40
npm run images:review
```

The major-brand pass runs Commons exact-reference batches for Tier 1 and Tier 2, prioritizes gaps and homepage features, and prints the yield per batch. The contextual pass adds regional aliases, model and caliber combinations, and dial or bezel descriptions when catalog data is available. Use `--major --sources openverse,flickr,met,cleveland --limit 12` for an additional provider batch. Checkpoints and cached results carry between runs.

**Recommended for Approval** groups assignments by source photograph. It displays source evidence, observations, a primary suggestion and any eligible representative targets. **Needs evidence** lists further leads, including possible exact matches. **All source photographs** retains every record. Use **Deprioritize** to set aside a source and **Restore to triage** from the Deprioritized view to return it to the evidence queue. Review decisions and triage changes retain their history. The AI-assisted notes in `.watch-images/phase-3-visual-observations.json` record observed evidence and any uncertainty. They are separate from approval.

1. In **Recommended for Approval**, select **Open review record**, then **Load photo**. Open the source and license links and inspect the original file and its attribution rules. Review the exact variant against the catalog specification and record the evidence.
2. Open **Review approval**, select **Exact reference** or **Representative image**, complete the identity and original reuse confirmations, and press the approval button. For a representative approval, record the pictured reference if known.
3. To reuse an approved image, open **Assign representative image**. Select the intended same-family entries, confirm each assignment and select **Save assignments**. **Select suggested references** can populate the checkboxes for you to verify. A direct grant must explicitly permit representative use in order to use this option.
4. After finishing human review, run `npm run images:publish`, then `npm run images:audit` and `npm run build`. Review the generated manifest and shared public renditions before deploying. If permission expires or an approval is revoked, remove the approval, publish again and rebuild.

Generate current source and coverage details with `npm run images:curate`. Use `npm run images:curate -- --sheets` to make local contact sheets of uninspected previews. Contact sheets are private thumbnails for screening. Approval uses the original bytes and source evidence.

### Contributions and manufacturer outreach

The site footer links to **Contribute photos** and its GitHub issue template. To intake a contribution, verify the original submission, photographer, identity and per-file permission statement. In the local dashboard, select the pictured reference and **Add photo**. Supply the original attachment, issue permalink, original attachment URL, author and license URL. Use the permission statement permalink as evidence. The contribution instructions follow [GitHub’s image attachment requirements](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/attaching-files). For a direct grant, enter the actual scope, credit, rendition restrictions and any expiration. The contribution then follows the same approval and export process.

Run `npm run images:manufacturers` to generate 21 individual drafts, the official-contact index and the permission tracker in `.watch-images/manufacturer-outreach/`. The tracker carries forward your outreach and response fields when regenerated. Update **Contacted** only after sending and record the actual date. Keep private correspondence and asset grants in the ignored workspace. The [manufacturer permissions guide](docs/manufacturer-images.md) documents press-library terms and access.

## Project Structure

```
src/
  components/     Shared UI components
  data/           Seed data and data-access functions
  hooks/          React hooks (useSearch)
  pages/          Route-level page components
  types/          TypeScript type definitions
  utils/          Pure utility functions
```

## How to Add a New Watch

All watch entries live in `src/data/watches.ts`. To add a new base reference:

1. Create a `const` of type `Watch` with all required fields.
2. Use `buildExternalSearchLinks(brand, reference)` from `src/utils/marketplaceLinks.ts` for the `externalSearch` field — never hardcode marketplace URLs.
3. Set `isVariant: false` and `parentReferenceSlug: null`.
4. Add the entry to the `watches` array at the bottom of the file.

### Required fields checklist

| Field | Example |
|---|---|
| `id` | `"rolex-submariner-116610ln"` (url-safe slug, globally unique) |
| `brand` | `"Rolex"` |
| `brandSlug` | `"rolex"` |
| `model` | `"Submariner"` |
| `modelSlug` | `"submariner"` |
| `reference` | `"116610LN"` |
| `referenceSlug` | `"116610ln"` |
| `productionYears` | `"2010–2020"` or `"2021–present"` |
| `discontinued` | `true` or `false` |
| `tags` | `["dive", "steel", "rolex"]` |
| `externalSearch` | `buildExternalSearchLinks("Rolex", "116610LN")` |
| `_meta` | see below |

Nullable fields (`variant`, `variantSlug`, `nickname`, `imageUrl`, `notes`, `parentReferenceSlug`, all spec fields) can be set to `null`.

### `_meta` field

Every watch entry requires a `_meta` object:

```typescript
_meta: {
  verificationStatus: "unverified", // or "partially-reviewed" or "human-verified"
  confidence: 0.8,                  // 0.0–1.0, or null if human-verified
  sourceUrls: [],                   // array of source URLs
  sourceNotes: null,                // string or null
}
```

These fields are internal and not rendered in the UI. They exist to support a future verification workflow.

## How to Add a Variant

Variants are watch entries where `isVariant: true`. Use `resolveWatch()` from `src/utils/watchUtils.ts` to inherit fields from a base entry and override only what differs:

```typescript
const myVariant: Watch = resolveWatch(myBaseWatch, {
  id: "brand-model-ref-variant-slug",
  variant: "Blue Dial",
  variantSlug: "blue-dial",
  dialColor: "Blue",
  isVariant: true,
  parentReferenceSlug: "base-ref-slug",
  externalSearch: buildExternalSearchLinks("Brand", "REF blue dial"),
  _meta: { verificationStatus: "unverified", confidence: 0.8, sourceUrls: [], sourceNotes: null },
});
```

Key conventions for variants:

- `isVariant` must be `true`
- `parentReferenceSlug` must match the `referenceSlug` of the canonical base reference (the one with `isVariant: false`)
- `variantSlug` should be a url-safe slug of the variant name (e.g. `"blue-dial"`, `"white-dial"`)
- Only override fields that meaningfully differ from the base

The variant's URL will be: `/:brandSlug/:modelSlug/:referenceSlug/:variantSlug`

## Ordering Conventions

- In `watches.ts`: group entries by brand, then by model within the brand
- Brand index (`/brands`): sorted alphabetically by brand name
- Brand page (`/:brandSlug`): sorted by model then reference
- Model page (`/:brandSlug/:modelSlug`): base references first (chronological by release year), then variants
- Variant list on detail page: sorted alphabetically by variant name

## Path Construction

Always use `getWatchPath(watch)` from `src/utils/watchUtils.ts` to build watch URLs. Never construct paths inline in components.

## `_meta` and Future Verification UI

The `_meta` field on every `Watch` object is designed to support a future editor/verification UI where:

- `verificationStatus: "unverified"` — data needs human review
- `verificationStatus: "partially-reviewed"` — some fields have been checked against sources
- `verificationStatus: "human-verified"` — all fields verified against cited source URLs

`confidence` (0.0–1.0) reflects an estimated data quality score; set to `null` for human-verified entries.

`sourceUrls` and `sourceNotes` are intended for tracking which manufacturer pages, press releases, or database entries were used to verify each record.

These fields are stored but not surfaced in the UI.
