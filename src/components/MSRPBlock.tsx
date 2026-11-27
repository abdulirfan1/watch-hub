interface MSRPBlockProps {
  releaseMSRP: string | null;
  finalMSRP: string | null;
}

export function MSRPBlock({ releaseMSRP, finalMSRP }: MSRPBlockProps) {
  if (!releaseMSRP && !finalMSRP) return null;

  return (
    <section className="detail-section">
      <h2>Historical MSRP</h2>
      <div className="msrp-panel">
        <dl className="msrp-values">
          {releaseMSRP && <div><dt>Release MSRP</dt><dd className="technical">{releaseMSRP}</dd></div>}
          {finalMSRP && <div><dt>Final MSRP</dt><dd className="technical">{finalMSRP}</dd></div>}
        </dl>
        <p>These figures reflect the manufacturer’s suggested retail prices at the dates shown.</p>
      </div>
    </section>
  );
}
