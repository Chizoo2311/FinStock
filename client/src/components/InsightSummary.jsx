// source 'gemini' is labelled AI; anything else is the server's calculated wording.
export default function InsightSummary({ bullets, source }) {
  return <section className="insight-summary-block">
    <h4 className="insight-summary-heading">
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285f4" d="M12 2c1.2 6 4 8.8 10 10-6 1.2-8.8 4-10 10C10.8 16 8 13.2 2 12c6-1.2 8.8-4 10-10Z" />
        <path fill="#9b72f5" d="M20 1c.4 2 1 2.6 3 3-2 .4-2.6 1-3 3-.4-2-1-2.6-3-3 2-.4 2.6-1 3-3Z" />
      </svg>
      {source === 'gemini' ? 'AI Insight Summary' : 'Calculated Summary'}
    </h4>
    <ul className="insight-summary-bullets ia-summary-list">{bullets.filter(Boolean).map((bullet, index) => <li key={index}>{bullet}</li>)}</ul>
  </section>;
}
