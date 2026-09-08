import { createElement, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  BellRing,
  Boxes,
  CheckCircle2,
  CircleDollarSign,
  ShoppingCart,
  Truck,
} from 'lucide-react';
import './LandingPage.css';
import logo from '../../assets/david-home-logo.png';
import storefront from '../../assets/david-storefront.jpg';

const operatingHighlights = [
  {
    label: 'Inventory status',
    icon: Boxes,
  },
  {
    label: 'Point-of-sale workflow',
    icon: ShoppingCart,
  },
  {
    label: 'Purchase order tracking',
    icon: Truck,
  },
  {
    label: 'Stock alerts',
    icon: BellRing,
  },
  {
    label: 'Sales & cash',
    icon: CircleDollarSign,
  },
];

const featureCards = [
  {
    title: 'Inventory Control',
    description: 'Monitor product stock, reorder levels, and inventory movement in one view.',
    icon: Boxes,
  },
  {
    title: 'Sales & Payments',
    description: 'Process sales, record payments, and review transaction details.',
    icon: ShoppingCart,
  },
  {
    title: 'Supply & Procurement',
    description: 'Manage suppliers, purchase orders, and receiving progress.',
    icon: Truck,
  },
  {
    title: 'Reports & Audit History',
    description: 'Review sales, inventory, and audit activity from organized reports.',
    icon: BarChart3,
  },
];

const systemCapabilities = [
  'Product catalog and stock status',
  'Point-of-sale and transaction records',
  'Supplier and purchase order workflows',
  'Payments and daily cash monitoring',
  'Returns and item replacements',
  'User permissions, alerts, and audit history',
];

export default function FinStockLanding() {
  const landingRootRef = useRef(null);

  useEffect(() => {
    const revealItems = landingRootRef.current?.querySelectorAll('[data-reveal]') ?? [];

    if (!('IntersectionObserver' in window)) {
      revealItems.forEach((item) => item.classList.add('is-visible'));
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
          } else {
            entry.target.classList.remove('is-visible');
          }
        });
      },
      { threshold: 0.18, rootMargin: '-6% 0px -8%' },
    );

    revealItems.forEach((item) => observer.observe(item));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="landing-root" ref={landingRootRef}>
      <header className="landing-header">
        <div className="landing-shell landing-header-inner">
          <Link className="landing-brand" to="/" aria-label="David Home Finishing Center home">
            <span className="landing-brand-logo-wrap">
              <img src={logo} alt="" className="landing-brand-logo" />
            </span>
            <span className="landing-brand-copy">
              <strong>David Home Finishing Center</strong>
              <span>Inventory and Sales Management System</span>
            </span>
          </Link>

          <Link to="/login" className="landing-login-btn">
            Log In <ArrowRight size={18} />
          </Link>
        </div>
      </header>

      <main>
        <section className="landing-hero" aria-labelledby="landing-hero-heading">
          <div className="landing-hero-photo" aria-hidden="true">
            <img src={storefront} alt="" />
          </div>
          <div className="landing-hero-corner landing-hero-corner-blue" aria-hidden="true" />
          <div className="landing-hero-corner landing-hero-corner-gold" aria-hidden="true" />

          <div className="landing-shell landing-hero-inner">
            <div className="landing-hero-copy landing-reveal" data-reveal>
              <span className="landing-heading-rule" aria-hidden="true" />
              <p className="landing-eyebrow">FINSTOCK</p>
              <h1 id="landing-hero-heading" className="landing-hero-title">
                Your <span className="landing-title-blue">Inventory</span> &amp;
                <span className="landing-hero-title-line"><strong>Sales</strong> Dashboard</span>
              </h1>
              <p className="landing-hero-text">
                A centralized system for managing products, monitoring stock, processing sales,
                tracking purchases, and reviewing daily operations in one place.
              </p>

              <div className="landing-highlight-list" aria-label="Core system workflows">
                {operatingHighlights.map(({ label, icon }, index) => (
                  <div
                    className="landing-highlight"
                    key={label}
                    role="img"
                    aria-label={label}
                    title={label}
                    style={{ '--highlight-delay': `${0.68 + index * 0.08}s` }}
                  >
                    <span className="landing-highlight-icon">{createElement(icon, { size: 21 })}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </section>

        <section className="landing-features" aria-labelledby="landing-features-heading">
          <span className="landing-feature-dots landing-feature-dots-left" aria-hidden="true" />
          <span className="landing-feature-dots landing-feature-dots-right" aria-hidden="true" />

          <div className="landing-shell">
            <div className="landing-section-heading landing-reveal" data-reveal>
              <p className="landing-eyebrow">SYSTEM FEATURES</p>
              <span className="landing-section-rule" aria-hidden="true" />
              <h2 id="landing-features-heading">
                Tools Built for <span>Daily Operations</span>
              </h2>
              <p>Connected workflows for inventory, sales, procurement, reporting, and administration.</p>
            </div>

            <div className="landing-feature-grid">
              {featureCards.map(({ title, description, icon }, index) => (
                <article
                  className={`landing-feature-card landing-feature-card-${index % 2 === 0 ? 'blue' : 'gold'} landing-reveal`}
                  data-reveal
                  key={title}
                  style={{ '--reveal-delay': `${index * 95}ms` }}
                >
                  <span className="landing-feature-card-accent" aria-hidden="true">
                    {createElement(icon, { size: 84 })}
                  </span>
                  <span className="landing-feature-icon">{createElement(icon, { size: 28 })}</span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                  <span className="landing-feature-card-footer" aria-hidden="true">
                    <span className="landing-feature-card-rule" />
                    <span className="landing-feature-card-arrow"><ArrowRight size={19} /></span>
                  </span>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="landing-operations" aria-labelledby="landing-operations-heading">
          <div className="landing-shell landing-operations-panel">
            <div className="landing-operations-copy landing-reveal" data-reveal>
              <p className="landing-eyebrow">YOUR SYSTEM</p>
              <h2 id="landing-operations-heading">Built Around Your Workflow</h2>
              <p className="landing-operations-text">
                FinStock brings David Home Finishing Center’s core inventory, sales, purchasing,
                and administrative work into one secure management system.
              </p>

              <div className="landing-capabilities">
                {systemCapabilities.map((capability) => (
                  <div className="landing-capability" key={capability}>
                    <CheckCircle2 size={20} />
                    <span>{capability}</span>
                  </div>
                ))}
              </div>
            </div>

            <aside className="landing-cta-card landing-reveal" data-reveal style={{ '--reveal-delay': '110ms' }}>
              <span className="landing-heading-rule" aria-hidden="true" />
              <h2>Ready to work?</h2>
              <p>Log in to manage inventory, process sales, review reports, and monitor your operations.</p>
              <Link to="/login" className="landing-cta-btn">
                Log In <ArrowRight size={23} />
              </Link>
            </aside>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-shell landing-footer-inner landing-reveal" data-reveal>
          <div className="landing-footer-brand">
            <img src={logo} alt="" />
            <span>
              <strong>David Home Finishing Center</strong>
              <small>Inventory and Sales Management System</small>
            </span>
          </div>
          <p>© 2026 David Home Finishing Center. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
