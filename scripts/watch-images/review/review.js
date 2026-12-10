const get = (id) => document.getElementById(id);

function element(tag, text, properties = {}) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return Object.assign(node, properties);
}

function link(text, href) {
  try {
    const url = new URL(href);
    if (url.protocol === "https:") return element("a", text, { href: url.href, target: "_blank", rel: "noopener noreferrer" });
  } catch {
    // Source was not supplied or could not be parsed.
  }
  return element("span", text);
}

async function api(path, body) {
  const response = await fetch(path, body ? {
    method: "POST", headers: { "Content-Type": "application/json", "X-Watch-Hub-Review": "local" },
    body: JSON.stringify(body),
  } : undefined);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Request failed");
  return result;
}

const matchLabels = { "exact-reference": "Exact-reference evidence", "model-family": "Representative candidate", unverified: "Unverified match" };
const statusLabels = { pending: "Pending", approved: "Approved", rejected: "Rejected", incorrect: "Incorrect match" };
const specificationFields = {
  productionYears: "Production", dialColor: "Dial", caseMaterial: "Case material", caseSize: "Case size",
  thickness: "Thickness", lugWidth: "Lug width", bracelet: "Bracelet or strap", movement: "Movement",
  crystal: "Crystal", waterResistance: "Water resistance", powerReserve: "Power reserve",
  releaseMSRP: "Release MSRP", finalMSRP: "Final MSRP",
};
const controls = get("references");
const filter = get("status-filter");
const message = get("message");
const manual = get("manual");
const showManual = get("show-manual");
let entries = [];
let selected;
let current;
let brandProgress = [];
let shown = 24;
let photosShown = 18;
let photos = [];
let mode = "photos";
let photoSelection;
const photoFilter = get("photo-filter");
const brandFilter = get("brand-filter");
const familyFilter = get("family-filter");
const matchFilter = get("match-filter");
const licenseFilter = get("license-filter");
const sortFilter = get("sort-filter");

function switchView(next) {
  mode = next;
  get("show-photos").setAttribute("aria-pressed", String(mode === "photos"));
  get("show-references").setAttribute("aria-pressed", String(mode === "references"));
  get("photo-queue").hidden = mode !== "photos";
  get("reference").hidden = get("review").hidden = mode !== "references" || !current;
  if (mode === "photos") renderPhotos();
}

function renderPhotos() {
  const queue = photoFilter.value;
  const titles = { recommended: "Recommended for Approval", evidence: "Photographs needing evidence",
    deprioritized: "Deprioritized photographs", all: "All source photographs" };
  get("photo-queue-title").textContent = titles[queue];
  const known = new Map(entries.map((row) => [row.id, row]));
  const query = get("query").value.trim().toLowerCase();
  const relevant = (photo) => photo.associated.some((id) => {
    const entry = known.get(id);
    return entry && (!brandFilter.value || entry.brandSlug === brandFilter.value)
      && (!familyFilter.value || `${entry.brandSlug}/${entry.modelSlug}` === familyFilter.value)
      && (!query || [entry.brand, entry.model, entry.reference, photo.title].join(" ").toLowerCase().includes(query));
  });
  const lower = new Set(["Deprioritized", "Duplicate", "Incorrect or unrelated", "Poor image quality", "Insufficient licensing evidence"]);
  const visible = photos.filter((photo) => relevant(photo) && (queue === "all"
    || (queue === "recommended" && (photo.recommended || photo.gallery))
    || (queue === "evidence" && photo.pending && !photo.recommended && !photo.gallery && (photo.followup || photo.disposition === "restore"))
    || (queue === "deprioritized" && photo.pending && lower.has(photo.classification) && photo.disposition !== "restore")));
  if (queue === "evidence") {
    visible.sort((a, b) => Number(b.possibleExact.length > 0) - Number(a.possibleExact.length > 0)
      || b.provisional.length - a.provisional.length);
  }
  const count = new Set(visible.flatMap((photo) => queue === "recommended"
    ? photo.recommended ? [photo.recommended.exact, ...photo.recommended.representative].filter(Boolean) : []
    : [...photo.possibleExact, ...photo.provisional])).size;
  const galleryCount = visible.filter((photo) => photo.gallery).length;
  get("photo-summary").textContent = queue === "recommended"
    ? `${visible.length - galleryCount} primary photographs could cover ${count} entries after human approval. ${galleryCount} gallery suggestions.`
    : `${visible.length} source photographs in this view. ${count} catalog entries with leads.`;
  const label = (id) => {
    const row = known.get(id);
    return row ? [row.brand, row.model, row.reference, row.variant].filter(Boolean).join(" ") : id;
  };
  get("photo-results").replaceChildren(...visible.slice(0, photosShown).map((photo) => {
    const card = element("article", undefined, { className: "candidate" });
    const visual = element("div", undefined, { className: "preview" });
    if (photo.hasThumbnail) visual.append(element("img", undefined, {
      src: `/api/photos/${photo.key}/thumbnail`, alt: photo.title, loading: "lazy", decoding: "async",
    }));
    else visual.append(link("View original source", photo.sourcePage));
    const content = element("div");
    content.append(element("h3", photo.title), element("p", photo.classification, { className: "kicker" }));
    content.append(element("p", photo.observation ? `AI-assisted observation · ${photo.observation.evidence}` : "Visual inspection pending.", { className: "hint" }));
    if (photo.observation?.evidenceUrl) content.append(link("Identification evidence", photo.observation.evidenceUrl));
    if (photo.recommended?.exact) content.append(element("p", `Suggested primary · ${label(photo.recommended.exact)}`));
    else if (photo.possibleExact.length) content.append(element("p", `Possible exact · ${photo.possibleExact.map(label).join(", ")}`, { className: "hint" }));
    if (photo.gallery) content.append(element("p", `Suggested gallery detail · ${label(photo.gallery)}`, { className: "hint" }));
    const targets = photo.recommended?.representative ?? photo.provisional;
    if (targets.length) {
      const detail = element("details");
      detail.append(element("summary", `${targets.length} potential representative assignments`),
        element("p", targets.map(label).join(", "), { className: "hint" }));
      content.append(detail);
    }
    content.append(element("p", `${photo.count} original assignments`, { className: "hint" }));
    const actions = element("div", undefined, { className: "actions" });
    const open = element("button", "Open review record", { type: "button" });
    open.addEventListener("click", () => {
      photoSelection = photo;
      filter.value = photo.approval;
      matchFilter.value = "all";
      licenseFilter.value = "";
      switchView("references");
      openReference(photo.watchId);
    });
    const deprioritized = photo.disposition === "deprioritized" || (lower.has(photo.classification) && photo.disposition !== "restore");
    const triage = element("button", deprioritized ? "Restore to triage" : "Deprioritize", { type: "button" });
    triage.addEventListener("click", async () => {
      triage.disabled = true;
      try {
        await api(`/api/photos/${photo.key}`, { disposition: deprioritized ? "restore" : "deprioritized" });
        await refresh();
      } catch (error) {
        message.textContent = error.message;
        triage.disabled = false;
      }
    });
    actions.append(open, link("Source page", photo.sourcePage));
    if (photo.pending) actions.append(triage);
    content.append(actions);
    card.append(visual, content);
    return card;
  }));
  get("more-photos").hidden = visible.length <= photosShown;
}

function setOptions(select, first, options) {
  const value = select.value;
  select.replaceChildren(element("option", first, { value: "" }),
    ...options.map(([key, label]) => element("option", label, { value: key })));
  if (options.some(([key]) => key === value)) select.value = value;
}

function fillFamilies() {
  const choices = new Map(entries.filter((row) => !brandFilter.value || row.brandSlug === brandFilter.value)
    .map((row) => [`${row.brandSlug}/${row.modelSlug}`, brandFilter.value ? row.model : `${row.brand} ${row.model}`]));
  setOptions(familyFilter, "All model families", [...choices].sort((a, b) => a[1].localeCompare(b[1])));
}

function renderProgress() {
  const rows = brandProgress.filter((row) => !brandFilter.value || row.slug === brandFilter.value);
  const total = rows.reduce((count, row) => count + row.total, 0);
  const searched = rows.reduce((count, row) => count + row.searched, 0);
  const pending = rows.reduce((count, row) => count + row.pending, 0);
  const failures = rows.reduce((count, row) => count + row.failures, 0);
  const exact = rows.reduce((count, row) => count + row.exact, 0);
  const representative = rows.reduce((count, row) => count + row.representative, 0);
  const progress = element("progress", undefined, { max: total || 1, value: searched });
  progress.setAttribute("aria-label", "Search progress");
  get("brand-progress").replaceChildren(progress,
    element("p", `${searched} / ${total} searched · ${pending.toLocaleString()} pending`),
    element("p", `${exact} exact · ${representative} representative · ${total - exact - representative} placeholders`),
    ...(failures ? [element("p", `${failures} provider checkpoints need retry`)] : []));
}

function setManual(open) {
  manual.hidden = !open;
  showManual.setAttribute("aria-expanded", String(open));
  if (open) get("manual-form").elements.file.focus();
}

function fillReferences() {
  const query = get("query").value.toLowerCase().trim();
  const compact = query.replace(/[^a-z0-9]/g, "");
  const matches = entries.filter((row) => [row.brand, row.model, row.reference, row.variant].join(" ").toLowerCase().includes(query)
    || compact && row.reference.toLowerCase().replace(/[^a-z0-9]/g, "").includes(compact));
  const visible = matches.filter((row) => (!brandFilter.value || row.brandSlug === brandFilter.value)
    && (!familyFilter.value || `${row.brandSlug}/${row.modelSlug}` === familyFilter.value));
  visible.sort((a, b) => Number(b.licensedExact > 0) - Number(a.licensedExact > 0)
    || Number(b.pending > 0) - Number(a.pending > 0) || a.brand.localeCompare(b.brand)
    || a.model.localeCompare(b.model) || a.reference.localeCompare(b.reference));
  controls.replaceChildren(...visible.map((row) => {
    const title = [row.brand, row.model, row.reference, row.variant].filter(Boolean).join(" · ");
    return element("option", row.pending ? `${title} (${row.pending} pending)` : title, { value: row.id });
  }));
  controls.value = visible.some((row) => row.id === selected) ? selected : (visible[0]?.id ?? "");
  get("reference-count").textContent = `${visible.length} catalog entries`;
}

function check(label, name) {
  const field = element("label", undefined, { className: "check" });
  field.append(element("input", undefined, { type: "checkbox", name, required: true }), document.createTextNode(label));
  return field;
}

function previewFor(row) {
  const panel = element("div", undefined, { className: "preview" });
  if (!row.rightsReady && row.approval !== "approved") {
    panel.append(link("View photo at source", row.sourcePage));
    return panel;
  }
  const button = element("button", "Load photo", { type: "button" });
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const response = await fetch(`/api/candidates/${row.id}/preview`);
      if (!response.ok) throw new Error((await response.json()).error);
      const blob = await response.blob();
      const src = URL.createObjectURL(blob);
      const image = element("img", undefined, { src, alt: row.title });
      image.addEventListener("load", () => URL.revokeObjectURL(src), { once: true });
      image.addEventListener("error", () => {
        URL.revokeObjectURL(src);
        panel.replaceChildren(button);
        button.disabled = false;
        message.textContent = "The browser could not display this photograph.";
      }, { once: true });
      panel.replaceChildren(image);
    } catch (error) {
      button.disabled = false;
      message.textContent = error.message;
    }
  });
  panel.append(button);
  return panel;
}

function candidate(row) {
  const card = element("article", undefined, { className: "candidate", tabIndex: -1 });
  const content = element("div");
  const state = element("p", [statusLabels[row.approval], row.assignmentOnly || (row.approval === "approved" && row.match === "model-family") ? "Representative image" : matchLabels[row.match], row.primary && !row.assignmentOnly ? "Primary" : ""]
    .filter(Boolean).join(" · "), { className: "kicker" });
  content.append(element("h3", row.title), state);
  if (row.duplicateCount) content.append(element("p", `Same source image appears on ${row.duplicateCount} other references.`, { className: "hint" }));
  if (row.approval === "pending" && !row.rightsReady) {
    content.append(element("p", "Reuse permission for this workflow needs verification.", { className: "warning" }));
  }
  if (row.match === "unverified") content.append(element("p", "Pictured reference is uncertain.", { className: "warning" }));
  if (row.suggestedPictured) {
    const pictured = current.family.find((entry) => entry.id === row.suggestedPictured);
    if (pictured) content.append(element("p", `Caption evidence points to ${pictured.reference}.`, { className: "hint" }));
  }
  if (row.description) content.append(element("p", row.description, { className: "hint" }));
  if (row.signals.length) content.append(element("p", row.signals.join(" · "), { className: "hint" }));
  const links = element("div", undefined, { className: "links" });
  links.append(link("Source page", row.sourcePage));
  if (row.referencedSource) links.append(link("Original upload", row.referencedSource));
  if (row.rights) {
    const { license, creator, licenseCheckedAt, notices, licenseEvidenceUrl } = row.rights;
    links.append(link([license.name, license.version].filter(Boolean).join(" "), license.url));
    if (licenseEvidenceUrl !== row.sourcePage && licenseEvidenceUrl !== license.url) {
      links.append(link("Rights evidence", licenseEvidenceUrl));
    }
    content.append(element("p", [creator, license.commercialUse ? "Commercial use permitted" : "Noncommercial use only",
      `Checked ${licenseCheckedAt.slice(0, 10)}`].filter(Boolean).join(" · ")));
    const modification = { allowed: "Resizing and format changes permitted", "resize-only": "Resize in original format only", none: "Original file only" };
    content.append(element("p", [modification[license.modificationPermission], license.shareAlike ? "ShareAlike applies" : ""]
      .filter(Boolean).join(" · "), { className: "hint" }));
    for (const notice of notices) content.append(element("p", notice, { className: "hint" }));
  }
  if (row.verificationNote) {
    content.append(element("p", row.verificationNote, { className: "hint" }));
  }
  if (row.review?.evidence) content.append(element("p", row.review.evidence, { className: "hint" }));
  if (row.reviewHistory?.length) {
    const history = element("details");
    history.append(element("summary", "Review history"), ...row.reviewHistory.map(({ approval, review }) =>
      element("p", [statusLabels[approval], review?.at, review?.evidence].filter(Boolean).join(" · "), { className: "hint" })));
    content.append(history);
  }
  content.append(links);

  const actions = element("div", undefined, { className: "actions" });
  const errorMessage = element("p", undefined, { className: "form-message", role: "status" });
  async function save(action, fields = {}) {
    errorMessage.textContent = "";
    for (const button of card.querySelectorAll("button")) button.disabled = true;
    try {
      await api(`/api/candidates/${row.id}`, { action, ...fields });
      await refresh();
      if (action === "approve") {
        filter.value = "approved";
        render();
      }
      message.textContent = "Review saved.";
    } catch (error) {
      errorMessage.textContent = error.message;
      for (const button of card.querySelectorAll("button")) button.disabled = false;
    }
  }

  const action = (text, verb) => {
    const button = element("button", text, { type: "button" });
    button.dataset.action = verb;
    button.addEventListener("click", () => save(verb));
    actions.append(button);
  };
  if (row.assignmentOnly) {
    const origin = element("button", "Open approval record", { type: "button" });
    origin.addEventListener("click", () => openReference(row.watchId));
    actions.append(origin);
  } else if (row.approval === "pending" || row.approval === "approved") {
    action("Reject", "rejected");
    action("Flag incorrect match", "incorrect");
    if (row.approval === "approved" && !row.primary) action("Make primary", "primary");
  } else action("Return to pending", "pending");

  if (row.approval === "pending" && row.rightsReady) {
    const approval = element("details");
    approval.dataset.approval = "true";
    const form = element("form");
    const classification = element("select", undefined, { name: "classification" });
    classification.append(element("option", "Exact reference", { value: "exact" }),
      element("option", "Representative image", { value: "representative" }));
    const suggestion = photoSelection?.key === row.curationKey ? photoSelection : undefined;
    const recommendFamily = suggestion?.recommended ? !suggestion.recommended.exact : row.match === "model-family";
    classification.options[1].disabled = !row.representativeAllowed;
    classification.value = recommendFamily && row.representativeAllowed ? "representative" : "exact";
    const classificationLabel = element("label", "Approve as");
    classificationLabel.append(classification);

    const pictured = element("select", undefined, { name: "picturedId" });
    pictured.append(element("option", "Unknown or outside the catalog", { value: "" }),
      ...current.family.filter((entry) => entry.reference !== current.watch.reference).map((entry) => element(
        "option", [entry.reference, entry.variant].filter(Boolean).join(" · "), { value: entry.id },
      )));
    pictured.value = suggestion?.observation?.picturedReference || suggestion?.observation?.distinctFrom ? "" : row.suggestedPictured ?? "";
    const picturedLabel = element("label", "Pictured reference in Watch Hub");
    picturedLabel.append(pictured);
    const manualLabel = element("label", "Pictured reference if known");
    manualLabel.append(element("input", undefined, { name: "picturedReference", maxLength: 100,
      value: suggestion?.observation?.picturedReference ?? "" }));
    const familyCheck = check("I confirmed a different reference from the same model family is pictured.", "confirmFamily");
    const exactCheck = check("I confirmed this is a real photograph of the exact reference and variant.", "confirmExact");
    const evidence = element("label", "Identity evidence");
    evidence.append(element("textarea", undefined, {
      name: "evidence", required: true, maxLength: 4000, rows: 2,
      placeholder: "Caption, reference engraving, or other documentation identifying the pictured watch",
    }));
    const submit = element("button", "Approve photograph", { type: "submit" });
    function updateClassification() {
      const representative = classification.value === "representative";
      picturedLabel.hidden = manualLabel.hidden = familyCheck.hidden = !representative;
      exactCheck.hidden = representative;
      familyCheck.querySelector("input").disabled = !representative;
      exactCheck.querySelector("input").disabled = representative;
      submit.textContent = representative ? "Approve representative image" : "Approve exact reference";
    }
    classification.addEventListener("change", updateClassification);
    updateClassification();
    form.append(classificationLabel, picturedLabel, manualLabel, evidence, exactCheck, familyCheck,
      check("I checked the original source and verified reuse and attribution terms.", "confirmRights"), submit);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const fields = new FormData(form);
      save("approve", { ...Object.fromEntries(fields), confirmExact: fields.has("confirmExact"),
        confirmFamily: fields.has("confirmFamily"), confirmRights: fields.has("confirmRights") });
    });
    approval.append(element("summary", "Review approval"), form);
    content.append(approval);
  }

  if (row.approval === "approved" && !row.assignmentOnly && row.representativeAllowed) {
    const form = element("form");
    const assignments = element("details");
    const targets = element("fieldset", undefined, { className: "assignment-options" });
    targets.append(element("legend", "Same-family references"));
    const pictured = row.match === "exact-reference" ? current.watch.reference : row.pictured?.reference;
    for (const entry of current.family.filter((entry) => entry.reference !== pictured)) {
      const anchor = row.match === "model-family" && entry.id === row.watchId;
      const option = element("label", undefined, { className: "check" });
      option.append(element("input", undefined, {
        type: "checkbox", name: "target", value: entry.id, disabled: anchor,
        checked: anchor || row.representativeFor?.includes(entry.id) || false,
      }), document.createTextNode([entry.reference, entry.variant].filter(Boolean).join(" · ")));
      targets.append(option);
    }
    const suggested = photoSelection?.key === row.curationKey ? photoSelection.recommended?.representative ?? [] : [];
    if (suggested.length) {
      const selectSuggested = element("button", `Select ${suggested.length} suggested references`, { type: "button" });
      selectSuggested.addEventListener("click", () => {
        for (const input of targets.querySelectorAll("input")) {
          if (suggested.includes(input.value)) input.checked = true;
        }
      });
      form.append(selectSuggested);
    }
    form.append(targets, check("I confirmed each assignment belongs to the pictured watch’s model family.", "confirmFamily"),
      element("button", "Save assignments", { type: "submit" }));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const fields = new FormData(form);
      const ids = fields.getAll("target");
      if (row.match === "model-family") ids.push(row.watchId);
      save("assign", { targets: ids, confirmFamily: fields.has("confirmFamily") });
    });
    assignments.append(element("summary", "Assign representative image"), form);
    content.append(assignments);
  }

  content.append(actions, errorMessage);
  card.append(previewFor(row), content);
  return card;
}

function render() {
  if (!current) return;
  const { watch, candidates } = current;
  get("brand").textContent = watch.brand;
  get("watch-title").textContent = watch.model;
  get("reference-number").textContent = [watch.reference, watch.variant, watch.nickname].filter(Boolean).join(" · ");
  get("specifications").replaceChildren(...Object.entries(specificationFields).filter(([key]) => watch[key]).map(([key, title]) => {
    const item = element("div");
    item.append(element("dt", title), element("dd", watch[key]));
    return item;
  }));
  get("watch-notes").textContent = watch.notes ?? "";
  get("reference").hidden = get("review").hidden = mode !== "references";
  const licenseLabel = (row) => row.rightsReady ? row.rights.license.name : "Needs rights verification";
  setOptions(licenseFilter, "All licenses", [...new Set(candidates.map(licenseLabel))].sort().map((name) => [name, name]));
  const visible = candidates.filter((row) => (filter.value === "all" || row.approval === filter.value)
    && (matchFilter.value === "all" || (row.assignmentOnly ? "model-family" : row.match) === matchFilter.value)
    && (!licenseFilter.value || licenseLabel(row) === licenseFilter.value));
  if (sortFilter.value === "score") visible.sort((a, b) => b.score - a.score);
  if (sortFilter.value === "title") visible.sort((a, b) => a.title.localeCompare(b.title));
  if (photoSelection?.watchId === watch.id) {
    visible.sort((a, b) => Number(b.id === photoSelection.candidateId) - Number(a.id === photoSelection.candidateId));
  }
  get("candidates").replaceChildren(...(visible.length ? visible.slice(0, shown).map(candidate) : [
    element("p", "No candidates in this view.", { className: "hint" }),
  ]));
  get("more-candidates").hidden = visible.length <= shown;
}

async function select(id) {
  if (!id) return;
  if (selected !== id) shown = 24;
  selected = id;
  controls.value = id;
  const result = await api(`/api/watch?id=${encodeURIComponent(id)}`);
  if (selected === id) {
    current = result;
    render();
  }
}

async function refresh() {
  [entries, brandProgress, photos] = await Promise.all([api("/api/watches"), api("/api/coverage"), api("/api/photos")]);
  setOptions(brandFilter, "All brands", brandProgress.map((row) => [row.slug, row.brand]).sort((a, b) => a[1].localeCompare(b[1])));
  fillFamilies();
  fillReferences();
  renderProgress();
  renderPhotos();
  await select(controls.value);
}

function openReference(id) {
  setManual(false);
  get("manual-form").reset();
  get("manual-form").querySelector(".form-message").textContent = "";
  message.textContent = "";
  select(id).catch((error) => { message.textContent = error.message; });
}

function filterReferences() {
  fillReferences();
  photosShown = 18;
  renderPhotos();
  if (!controls.value) {
    selected = undefined;
    current = undefined;
    get("reference").hidden = get("review").hidden = true;
    setManual(false);
  } else if (controls.value !== selected) {
    openReference(controls.value);
  }
}

function localFile(file) {
  if (file.size > 24 * 1024 * 1024) throw new Error("Photograph exceeds the 24 MiB limit.");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(new Error("Photograph could not be read."));
    reader.readAsDataURL(file);
  });
}

showManual.addEventListener("click", () => setManual(manual.hidden));
controls.addEventListener("change", () => {
  photoSelection = undefined;
  switchView("references");
  openReference(controls.value);
});
get("show-photos").addEventListener("click", () => { setManual(false); switchView("photos"); });
get("show-references").addEventListener("click", () => switchView("references"));
photoFilter.addEventListener("change", () => { photosShown = 18; renderPhotos(); });
get("more-photos").addEventListener("click", () => { photosShown += 18; renderPhotos(); });
get("query").addEventListener("input", filterReferences);
brandFilter.addEventListener("change", () => {
  fillFamilies();
  renderProgress();
  filterReferences();
});
familyFilter.addEventListener("change", filterReferences);
for (const control of [filter, matchFilter, licenseFilter, sortFilter]) {
  control.addEventListener("change", () => { shown = 24; render(); });
}
get("more-candidates").addEventListener("click", () => { shown += 24; render(); });

document.addEventListener("keydown", (event) => {
  if (!(event.target instanceof Element) || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey
      || event.target.closest("input, select, textarea, button, summary, a, [contenteditable]")) return;
  const key = event.key.toLowerCase();
  if (key === "[" || key === "]") {
    const index = controls.selectedIndex + (key === "]" ? 1 : -1);
    if (controls.options[index]) openReference(controls.options[index].value);
  } else if (["a", "r", "j", "k"].includes(key)) {
    const cards = [...get("candidates").querySelectorAll(".candidate")];
    const active = event.target.closest(".candidate");
    const index = cards.indexOf(active);
    if (key === "a") (active ?? cards[0])?.querySelector("[data-approval] summary")?.click();
    if (key === "r") active?.querySelector('[data-action="rejected"]')?.click();
    if (key === "j" || key === "k") cards[index < 0 ? 0 : index + (key === "j" ? 1 : -1)]?.focus();
  } else return;
  event.preventDefault();
});

get("manual-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const formMessage = form.querySelector(".form-message");
  formMessage.textContent = "";
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    const fields = new FormData(form);
    const watchId = selected;
    const file = await localFile(fields.get("file"));
    await api("/api/manual", {
      ...Object.fromEntries(fields), watchId, file, confirmRights: fields.has("confirmRights"),
      commercialUse: fields.has("commercialUse"), shareAlike: fields.has("shareAlike"), representativeUse: fields.has("representativeUse"),
    });
    form.reset();
    setManual(false);
    filter.value = "pending";
    await refresh();
    message.textContent = "Photograph added to the review queue.";
  } catch (error) {
    formMessage.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
});

refresh().catch((error) => { message.textContent = error.message; });
