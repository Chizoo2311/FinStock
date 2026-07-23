import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BarChart3, Boxes, CheckCircle2, ClipboardList, TrendingUp } from 'lucide-react';
import './LandingPage.css';
import logo from '../../assets/david.svg';
import landingPagePic from '../../assets/landingpagepic.jpg';

export default function FinStockLanding() {
  const [headerVisible, setHeaderVisible] = useState(true);
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const [pageReady, setPageReady] = useState(false);
  const lastScrollY = useRef(0);
  const rootRef = useRef(null);

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      const isScrollingUp = currentScrollY < lastScrollY.current;

      setHeaderScrolled(currentScrollY > 8);
      setHeaderVisible(currentScrollY < 8 || isScrollingUp);
      lastScrollY.current = currentScrollY;
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });

    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => setPageReady(true), 1200);

    return () => window.clearTimeout(timeout);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    const revealItems = root.querySelectorAll('.landing-reveal');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in-view');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.16 }
    );

    revealItems.forEach((item) => observer.observe(item));

    return () => observer.disconnect();
  }, []);

  const benefits = [
    'Live stock level updates',
    'Admin & employee access roles',
    'Product category organization',
    'Low-stock alerts & notifications',
    'Daily & monthly sales summaries',
    'Secure & always accessible',
  ];

  const featureCards = [
    {
      title: 'Inventory at a Glance',
      description: 'See real-time stock levels for tiles, marble, granite, and all finishing materials in one view.',
      icon: Boxes,
    },
    {
      title: 'Sales Reports',
      description: 'Review daily, weekly, and monthly sales performance with detailed breakdowns by product.',
      icon: BarChart3,
    },
    {
      title: 'Business Insights',
      description: 'Spot trends, best-sellers, and slow-moving items to make smarter restocking decisions.',
      icon: TrendingUp,
    },
    {
      title: 'Order Tracking',
      description: 'Keep tabs on every customer order from receipt to delivery so nothing falls through.',
      icon: ClipboardList,
    },
  ];

  return (
    <div ref={rootRef} className={`landing-root${pageReady ? ' is-ready' : ' is-loading'}`}>
      <div className="landing-loader" aria-hidden={pageReady}>
        <div className="landing-loader-mark">
          <img src={logo} alt="" />
        </div>
        <div className="landing-loader-bar" />
      </div>

      <header className={`landing-header${headerVisible ? ' is-visible' : ' is-hidden'}${headerScrolled ? ' is-scrolled' : ''}`}>
        <div className="landing-shell landing-header-inner">
          <div className="landing-brand">
            <div className="landing-brand-logo-wrap">
              <img src={logo} alt="David Home Finishing Center" className="landing-brand-logo" />
            </div>
            <div>
              <h1 className="landing-brand-title">David Home Finishing Center</h1>
              <p className="landing-brand-subtitle">Inventory &amp; Sales Management System</p>
            </div>
          </div>
          <Link to="/login" className="landing-login-btn">Log In</Link>
        </div>
      </header>

      <main>
        <section className="landing-hero landing-reveal">
          <div className="landing-shell landing-hero-grid">
            <div className="landing-hero-copy">
              <p className="landing-pill">
                <span className="landing-pill-dot" />
                David Home Finishing Center
              </p>
              <h2 className="landing-hero-title">
                Your <span>Inventory</span> &amp;
                <br />
                <strong>Sales</strong> Dashboard
              </h2>
              <p className="landing-hero-text">
                Welcome to your smart management system. Monitor stock, track sales,
                and keep your business running smoothly from anywhere.
              </p>
              {/* CTA removed per request */}
            </div>

            <div className="landing-hero-media">
              <div className="landing-hero-visual">
                <img
                  src={landingPagePic}
                  alt="FinStock dashboard preview"
                  className="landing-hero-image"
                  onLoad={() => setPageReady(true)}
                />
              </div>
              <div className="landing-float-card top">
                <h3>98%</h3>
                <p>Accuracy Rate</p>
              </div>
              <div className="landing-float-card bottom">
                <h3>500+</h3>
                <p>Products Tracked</p>
              </div>
            </div>
          </div>
        </section>

        <section className="landing-features landing-reveal">
          <div className="landing-shell">
            <div className="landing-features-head">
              <p className="landing-eyebrow">SYSTEM FEATURES</p>
              <h3>Tools Built for Your Daily Operations</h3>
              <p>Everything you need to manage inventory, process sales, and keep your team aligned in one system.</p>
            </div>
            <div className="landing-feature-grid">
              {featureCards.map((card) => {
                const Icon = card.icon;
                return (
                  <article key={card.title} className="landing-feature-card landing-reveal">
                    <div className="landing-feature-icon">
                      <Icon size={24} />
                    </div>
                    <h4>{card.title}</h4>
                    <p>{card.description}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="landing-team landing-reveal">
          <div className="landing-shell landing-team-grid">
            <div>
              <p className="landing-eyebrow">YOUR SYSTEM</p>
              <h3>Designed for Your Team</h3>
              <p className="landing-team-text">
                This system is purpose-built for David Home Finishing Center to manage your full
                product catalog of tiles, marble, granite, and finishing materials with ease.
              </p>
              <div className="landing-benefits">
                {benefits.map((item) => (
                  <p key={item} className="landing-benefit-item landing-reveal">
                    <CheckCircle2 size={20} />
                    {item}
                  </p>
                ))}
              </div>
            </div>

            <aside className="landing-signin-card landing-reveal">
              <h4>Ready to work?</h4>
              <p>Sign in to access your inventory dashboard, review sales, and manage your operations.</p>
              <Link to="/login" className="landing-signin-btn">
                Sign In <ArrowRight size={22} />
              </Link>
            </aside>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-shell landing-footer-inner">
          <div className="landing-footer-brand">
            <img src={logo} alt="David Home Finishing Center" />
            <p>David Home Finishing Center</p>
          </div>
          <p className="landing-footer-copy">© 2026 David Home Finishing Center. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
