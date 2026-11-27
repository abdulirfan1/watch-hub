import type { WatchSpecs } from "../types";

const groups: { label: string; rows: [keyof WatchSpecs, string][] }[] = [
  { label: "Case", rows: [
    ["caseSize", "Diameter"],
    ["thickness", "Thickness"],
    ["lugWidth", "Lug width"],
    ["caseMaterial", "Case material"],
    ["crystal", "Crystal"],
    ["waterResistance", "Water resistance"],
  ] },
  { label: "Movement", rows: [
    ["movement", "Caliber"],
    ["powerReserve", "Power reserve"],
  ] },
  { label: "Dial & bracelet", rows: [
    ["dialColor", "Dial color"],
    ["bracelet", "Bracelet / strap"],
  ] },
];

export function WatchSpecsGrid({ specs }: { specs: WatchSpecs }) {
  const visible = groups.map((group) => ({
    ...group,
    rows: group.rows.filter(([key]) => specs[key]),
  })).filter((group) => group.rows.length > 0);

  return (
    <section className="detail-section">
      <h2>Specifications</h2>
      {visible.length > 0 ? (
        <div className="spec-groups">
          {visible.map((group) => (
            <table key={group.label} className="spec-table">
              <caption>{group.label}</caption>
              <tbody>
                {group.rows.map(([key, label]) => (
                  <tr key={key}>
                    <th scope="row">{label}</th>
                    <td className="technical">{specs[key]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </div>
      ) : <p className="muted">Specifications are unavailable for this reference.</p>}
    </section>
  );
}
