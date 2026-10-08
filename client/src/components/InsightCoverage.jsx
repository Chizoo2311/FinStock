import { ChevronDown, CircleCheck, CircleHelp } from 'lucide-react';
import './InsightCoverage.css';
import SystemState from './SystemState';
import { insightExclusionReason } from '../utils/insightEligibility.mjs';

export default function InsightCoverage({ items }) {
  const excluded = items.filter(item => insightExclusionReason(item));
  const count = items.length - excluded.length;
  return <section className="insight-coverage" aria-label="Forecast coverage">
    <div className="insight-coverage-counts" role="status">
      <span className="insight-coverage-ready"><CircleCheck size={16} /> <strong>{count}</strong> eligible products</span>
      <span className="insight-coverage-excluded"><CircleHelp size={16} /> <strong>{excluded.length}</strong> excluded</span>
    </div>
    {!count && <SystemState compact state="empty" title={items.length ? "No products eligible for forecasting" : "No active products to analyze"} message={items.length ? "Review the excluded products below. Record or verify sales history, then generate insights again. Regular reports and stock alerts remain available." : "Add an active product in Product Catalog, record sales, then generate insights again."} />}
    {excluded.length > 0 && <details>
      <summary><span className="coverage-show">View excluded</span><span className="coverage-hide">Hide excluded</span><ChevronDown size={16} /></summary>
      <ul className="insight-coverage-list">
        {excluded.map((item, index) => <li key={`${item.sku || item.productId}-${index}`}>
          <div className="insight-coverage-product"><strong>{item.productName || item.name || 'Unnamed product'}</strong><span>{item.sku || 'No SKU'}</span></div>
          <p>{insightExclusionReason(item)}</p>
        </li>)}
      </ul>
    </details>}
  </section>;
}
