import { PageHeader } from "../components/PageHeader";

const templates = {
  submission: "https://github.com/abdulirfan1/watch-hub/issues/new?template=photo-contribution.md",
  by: "https://creativecommons.org/licenses/by/4.0/",
  bySa: "https://creativecommons.org/licenses/by-sa/4.0/",
};

export default function ContributePhotosPage() {
  return (
    <div className="shell interior">
      <PageHeader title="Contribute watch photographs" subtitle="Help document a watch you can photograph yourself." />
      <div className="contribution-guide">
        <section aria-labelledby="photograph">
          <h2 id="photograph">Photograph the watch</h2>
          <ul>
            <li>Start with a straight-on dial photograph. Add a side profile, clasp, or caseback only when it shows a useful detail.</li>
            <li>Use diffuse light, a plain background, and sharp focus on the watch. Send JPEG or PNG, ideally at least 1,600 pixels along the longest edge. GitHub accepts images up to 10 MB each.</li>
            <li>Keep serial numbers, personal information, and unrelated people out of the frame. Remove embedded location data before posting. GitHub issues and attachments are public.</li>
          </ul>
        </section>
        <section aria-labelledby="identify">
          <h2 id="identify">Identify the pictured reference</h2>
          <p>Provide the brand, model, full reference and variant, dial and bezel colors, case material, and bracelet or strap. Include the Watch Hub reference page and explain how you confirmed the identification. A manufacturer listing or a redacted reference marking can help.</p>
        </section>
        <section aria-labelledby="permission">
          <h2 id="permission">Choose reuse terms</h2>
          <p>Submit a photograph you took and have the right to license. You retain your copyright. Buying or owning the watch gives you ownership of the watch itself. Photographs from retailers, manufacturers, or other photographers need permission from their rights holders.</p>
          <p>We suggest <a href={templates.by}>CC BY 4.0</a> for reuse with credit or <a href={templates.bySa}>CC BY-SA 4.0</a> to also require ShareAlike. Identify the license for each file and give your preferred credit name and link. A GitHub attachment alone leaves reuse permission unspecified.</p>
          <p>If you prefer to grant permission directly, state in writing that Watch Hub may store the photo on GitHub Pages, display it on permanent reference pages and listings, and resize and convert it for web delivery. Specify whether clearly labeled same-family use is permitted and include any credit, restrictions, or expiry date.</p>
        </section>
        <section aria-labelledby="submit">
          <h2 id="submit">Submit on GitHub</h2>
          <p>Use the photo contribution issue template, attach your files, and include the identification and permission for each one. Maintainers review identity, quality, and reuse terms in the same queue as other photographs. Publication requires approval.</p>
          <p><a href={templates.submission}>Open the photo contribution template</a></p>
        </section>
      </div>
    </div>
  );
}
