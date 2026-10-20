import { createElement } from 'react';
import { BellRing, Boxes, CircleDollarSign, ShoppingCart, Truck } from 'lucide-react';
import brandLogo from '../../assets/david-home-logo.png';
import storefrontPhoto from '../../assets/david-storefront.jpg';
import './AuthShowcase.css';

const authHighlights = [
  { label: 'Inventory status', icon: Boxes },
  { label: 'Point-of-sale workflow', icon: ShoppingCart },
  { label: 'Purchase order tracking', icon: Truck },
  { label: 'Stock alerts', icon: BellRing },
  { label: 'Sales and cash', icon: CircleDollarSign },
];

export default function AuthShowcase() {
  return (
    <aside className="auth-showcase" aria-label="David Home Finishing Center">
      <img
        className="auth-showcase-photo"
        src={storefrontPhoto}
        alt="David Home Finishing Center storefront in Lingayen, Pangasinan"
      />
      <div className="auth-showcase-wash" aria-hidden="true" />
      <div className="auth-showcase-dots" aria-hidden="true" />

      <div className="auth-showcase-content">
        <div className="auth-brand">
          <span className="auth-brand-logo-wrap">
            <img className="auth-brand-logo" src={brandLogo} alt="" />
          </span>
          <span className="auth-brand-copy">
            <strong>David Home Finishing Center</strong>
            <span>Inventory and Sales Management System</span>
          </span>
        </div>

        <div className="auth-system-pill">
          <span className="auth-system-dot" aria-hidden="true" />
          Inventory and Sales Management System
        </div>

        <p className="auth-showcase-title">
          Manage <span className="auth-title-blue">Better.</span>
          <span className="auth-title-line">
            Work <span className="auth-title-gold">Smarter.</span>
          </span>
        </p>

        <p className="auth-showcase-description">
          Log in to monitor stock, track sales, and keep David Home Finishing Center running smoothly.
        </p>

        <div className="auth-showcase-highlights" aria-label="Core system workflows">
          {authHighlights.map(({ label, icon }, index) => (
            <span
              className="auth-showcase-highlight"
              key={label}
              role="img"
              aria-label={label}
              title={label}
              style={{ '--auth-highlight-delay': `${0.48 + index * 0.08}s` }}
            >
              {createElement(icon, { size: 21 })}
            </span>
          ))}
        </div>

        <p className="auth-copyright">
          <span aria-hidden="true" />
          © 2026 David Home Finishing Center. All rights reserved.
        </p>
      </div>
    </aside>
  );
}
