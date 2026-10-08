import SystemState from './SystemState';
import { insightExclusionReason } from '../utils/insightEligibility.mjs';

export default function InsightCoverage({ items }) {
  const excluded = items.filter(item => insightExclusionReason(item));
  const count = items.length - excluded.length;
  return <section style={{ padding: '16px', overflowWrap: 'anywhere' }} aria-label="Forecast coverage">
    <p role="status">{count} products eligible for insights · {excluded.length} excluded</p>
    {!count && <SystemState compact state="empty" title={items.length ? "No products eligible for forecasting" : "No active products to analyze"} message={items.length ? "Review the excluded products below. Record or verify sales history, then generate insights again. Regular reports and stock alerts remain available." : "Add an active product in Product Catalog, record sales, then generate insights again."} />}
    {excluded.length > 0 && <details>
      <summary style={{ cursor: 'pointer' }}>View excluded products and reasons</summary>
      <ul style={{ maxHeight: '240px', overflowY: 'auto', paddingLeft: '24px' }}>
        {excluded.map((item, index) => <li key={`${item.sku || item.productId}-${index}`}>
          <strong>{item.productName || item.name || 'Unnamed product'}</strong> ({item.sku || 'No SKU'}) — {insightExclusionReason(item)}
        </li>)}
      </ul>
    </details>}
  </section>;
}
