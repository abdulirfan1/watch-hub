# Watch Hub image curation · Phase 3

November 27, 2026

51 photographs are ready for human review as primary images. They could cover 198 of 1,008 catalog entries, with 27 exact-reference and 171 labeled representative assignments. Two additional photographs show useful gallery details. All 1,008 entries still use placeholders. The work cost $0.

## Coverage and triage

| Measure | Phase 2 baseline | Phase 3 |
| --- | ---: | ---: |
| Catalog entries and brands | 1,008 / 70 | 1,008 / 70 |
| Commons model-family discovery | 1,008 | 1,008 |
| Entries with at least one targeted search | 68 | 635 |
| Pending candidate assignments | 2,745 | 2,752 |
| Distinct source records | 460 | 465 |
| Candidate assignments with verified reuse terms recorded | 2,419 | 2,426 |
| Licensed exact leads and entries | 59 / 32 | 66 / 35 |
| Licensed representative leads and entries | 2,360 / 349 | 2,360 / 349 |
| Approved or published photos | 0 | 0 |

Metadata and licensing evidence were screened for all 460 original records and the five new records. AI-assisted visual screening covered 384 private previews. The other 81 groups lack sufficient reuse evidence for the local preview workflow and are marked accordingly.

| Deprioritized source groups | Photos | Original assignments |
| --- | ---: | ---: |
| Incorrect or unrelated | 55 | 428 |
| Duplicate or near-duplicate | 34 | 212 |
| Poor image quality | 23 | 166 |
| Insufficient reuse evidence | 81 | 326 |
| **Total** | **193** | **1,132** |

Recommended for Approval has **53 items**, including two optional gallery details. Needs Evidence adds **7 shortlisted photos**. All source records, assignments, and prior review state remain available in the dashboard. Zero candidates were rejected through a human decision. The wider metadata pool points to 318 entries, including those already recommended. Reaching 250 entries with recommendations will take further identification or licensing evidence.

## Coverage by tier

| Priority | Catalog entries | Targeted search | Exact recommendations | Representative recommendations | Total recommended |
| --- | ---: | ---: | ---: | ---: | ---: |
| Tier 1 | 412 | 394 | 23 | 129 | 152 |
| Tier 2 | 236 | 234 | 4 | 34 | 38 |
| Tier 3 | 222 | 7 | 0 | 8 | 8 |
| Deferred | 138 | 0 | 0 | 0 | 0 |
| **Total** | **1,008** | **635** | **27** | **171** | **198** |

| Brand | Exact | Representative |
| --- | ---: | ---: |
| Rolex | 19 | 59 |
| Omega | 3 | 22 |
| Tudor | 1 | 12 |
| Cartier | 0 | 3 |
| Patek Philippe | 0 | 17 |
| TAG Heuer | 0 | 5 |
| Audemars Piguet | 0 | 8 |
| Vacheron Constantin | 0 | 3 |
| Seiko | 3 | 20 |
| Casio | 1 | 8 |
| Tissot | 0 | 3 |
| Orient | 0 | 3 |
| Baume & Mercier | 0 | 2 |
| Breguet | 0 | 2 |
| Chopard | 0 | 2 |
| Blancpain | 0 | 2 |

Every other brand has zero approval recommendations. The local `.watch-images/phase-3-curation.json` includes all 70 brands, the proposed assignments, and source-level observations.

## Homepage readiness

| Featured reference | Candidate for human review |
| --- | --- |
| Rolex Submariner 116610LN | Labeled 16610 representative image. A wider possible exact photo has conflicting caption transcriptions. The other exact lead is a tight bezel detail. [Representative source](https://commons.wikimedia.org/wiki/File:Rolex-Submariner.jpg) · [Possible exact source](https://commons.wikimedia.org/wiki/File:Rolex_Submariner_diving_watch.jpg) |
| Rolex GMT-Master II 116710BLNR | Exact recommendation with the blue-black bezel and Oyster bracelet in view. [Original source](https://commons.wikimedia.org/wiki/File:Rolex_GMT_Master_II_116710BLNR_Batman.jpg) |
| Omega Speedmaster Professional 311.30.42.30.01.005 | Exact recommendation from a photographer-identified set. The watch is pictured on a gray leather strap. A caseback view is eligible as an optional gallery detail. [Original source](https://commons.wikimedia.org/wiki/File:Speedmaster_(23456608783).jpg) |
| Tudor Black Bay 58 79030N | Labeled gold M79018V family representative. The Black Bay 54 M79000N-0001 also has an exact lead for consideration as a separate same-brand alternative. [Representative source](https://commons.wikimedia.org/wiki/File:Tudor_Black_Bay_58_ref._M79018V,_primo_modello_di_casa_Tudor_interamente_in_oro.jpg) |
| Grand Seiko SBGA211 | One unresolved source without verified reuse terms. No suitable Grand Seiko alternative was established. |
| Grand Seiko SLGH005 | No reusable exact or representative source found. Included in the Grand Seiko permission request. |

## Discovery and outreach

The corrected Commons method completed **567 eligible Tier 1 and Tier 2 entries**. Including earlier searches, 628 of 648 entries in those tiers have at least one targeted checkpoint. The remaining 20 already have licensed exact leads. The latest Commons sweep yielded three newly covered exact-lead entries, two Rolex and one Seiko, and seven exact candidate assignments. The first combined-query syntax returned zero for a known-positive control. The method was corrected, the affected searches were rerun, and the corrected query was checked against the same control.

All six homepage references received a supplemental Commons search using available contextual terms. Openverse, source-filtered Flickr through Openverse, the Met, and Cleveland Museum of Art were exercised in a smaller set of targeted searches. They yielded no additional licensed exact leads in this phase. Direct Flickr API access was unavailable. No multi-provider exhaustive pass is claimed.

[Manufacturer contacts and drafts](../.watch-images/manufacturer-outreach/README.md) covers 21 major brands with individual requests, reference links, media access requirements and applicable terms. The [local permissions tracker](../.watch-images/manufacturer-outreach/tracker.json) holds outreach, response, scope, attribution, restrictions and expiration fields. Some brands publish an official referral route only. No messages, applications, registrations, memberships, or agreements were submitted.

## Performance and validation

| Measurement | Before | After |
| --- | ---: | ---: |
| Vite entry JavaScript | 194,961 B | 195,351 B |
| Initial entry and catalog-index chunks, gzip | 124,602 B | 124,309 B |
| Built directory, disk usage | 2,420 KiB | 2,428 KiB |
| Private working directory, disk usage | about 52 MiB | about 75 MiB |
| Public watch-photo storage | 0 B | 0 B |

The contribution page loads in its own 3.34 kB chunk. Existing brand-specific catalog chunks and responsive photo renditions remain in use. The private preview thumbnails occupy about 8.8 MiB on disk. Cache, thumbnail, contact-sheet, and tracker files remain ignored.

The production build, license audit, strict TypeScript check of the image scripts, and all 19 image tests passed. Chrome rendered the contribution route at the GitHub Pages base path and opened an actual pending recommendation from the grouped dashboard at a 390 px viewport. The four homepage recommendation originals all loaded and passed the existing raster checks. The GitHub repository has issues enabled. Its contribution template becomes available once the repository change is on the default branch.

## Approve and publish

1. Run `npm run images:review` and open its loopback URL. Choose **Recommended for Approval** and **Open review record**. Use **Load photo**, inspect the original source and license, and compare the reference and variant against the catalog.
2. Under **Review approval**, select the classification, record the identity evidence, confirm reuse terms, and press the approval button. For a representative photo, record the pictured reference where known.
3. Use **Assign representative image** on the approved record to choose the same-family entries to cover. Review any suggested selections, confirm the assignments, and select **Save assignments**. Written grants need explicit representative scope.
4. Run `npm run images:publish`, `npm run images:audit`, and `npm run build`. Review the resulting manifest and assets before deploying. For a revocation, return the approval to pending or reject it, then repeat the export and build.

No publication or deployment was performed for Phase 3.
