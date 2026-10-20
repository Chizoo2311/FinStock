import React, { useState, useEffect } from 'react';
import { Menu, X, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import logo from "../../assets/david.svg";

export default function FeaturesPage() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [lastScrollY, setLastScrollY] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      
      if (currentScrollY < lastScrollY || currentScrollY < 50) {
        setIsVisible(true);
      } else if (currentScrollY > lastScrollY && currentScrollY > 50) {
        setIsVisible(false);
      }
      
      setLastScrollY(currentScrollY);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    
    return () => window.removeEventListener('scroll', handleScroll);
  }, [lastScrollY]);

  const inventoryFeatures = [
    "Real-time stock updates",
    "Prevent overstocking and stockouts",
    "Reduce manual errors",
    "Better control of inventory",
  ];

  const salesFeatures = [
    "Fast and smooth transactions",
    "Automatic sales and invoice records",
    "Real-time payment tracking",
    "Accurate and organized sales data",
  ];

  const analyticsFeatures = [
    "Track sales performance",
    "Monitor inventory movement",
    "Identify trends and opportunities",
    " Support better planning",
  ];

  return (
    <div style={styles.pageWrapper}>
      {/* Navigation - matching LandingPage style */}
      <nav style={{...styles.navContainer, ...(!isVisible && styles.navHidden)}}>
        <div style={styles.navWrapper}>
          <div style={styles.navContent}>
            <div style={styles.logoContainer}>
              <div style={styles.logoIcon}>
                <img src={logo} alt="Logo" style={styles.logoImg} />
              </div>
              <span style={styles.logoText}>FinStock</span>
            </div>

            <div className="nav-menu">
                          <Link to="/" className="nav-link">Home</Link>
                                        <Link to="/about" className="nav-link">About</Link>
                          <Link to="/features" className="nav-link">Features</Link>
                          <Link to="/login" className="nav-link">Log In</Link>
                          <Link to="/get-started">
                            <button className="btn-primary">Get Started</button>
                          </Link>
                        </div>

            <button 
              style={styles.mobileMenuBtn}
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              {mobileMenuOpen ? <X /> : <Menu />}
            </button>
          </div>

          {mobileMenuOpen && (
            <div style={styles.mobileMenu}>
              <Link to="/" style={styles.navLink}>Home</Link>
              <Link to="/features" style={styles.navLinkActive}>Features</Link>
              <Link to="/about" style={styles.navLink}>About</Link>
              <Link to="/login" style={styles.navLink}>Log In</Link>
              <Link to="/get-started">
                <button style={styles.btnPrimary}>Get Started</button>
              </Link>
            </div>
          )}
        </div>
      </nav>

      {/* Hero Section */}
      <section style={styles.heroSection}>
        <div style={styles.container}>
          <h1 style={styles.heroTitle}>
            Everything You Need to<br />
            <span style={styles.highlight}>Manage Your Business</span>
          </h1>
          <p style={styles.heroDescription}>
            FinStock is a simple, powerful system that helps MSMEs manage inventory, track sales, and make better business decisions—faster and with confidence.
          </p>
        </div>
      </section>

      {/* Inventory Management Section */}
      <section style={styles.featureSection}>
        <div style={styles.container}>
          <div style={styles.featureGrid}>
            <div style={styles.featureContent}>
              <h2 style={styles.featureTitle}>Inventory Management</h2>
              <p style={styles.featureDescription}>
                Stay in control of your stock with real-time inventory tracking designed for growing businesses.
              </p>
              <ul style={styles.featureList}>
                {inventoryFeatures.map((feature, index) => (
                  <li key={index} style={styles.featureItem}>
                    <Check size={20} color="#10b981" style={styles.checkIcon} />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div style={styles.featureCards}>
              <div style={{...styles.miniCard, backgroundColor: '#E0E7FF'}}>
                <div style={styles.miniIcon}>📊</div>
                <div>
                  <div style={styles.miniTitle}>Smart Stock Insights</div>
                  <div style={styles.miniText}>Get clear visibility of your inventory to make smarter stocking decisions.
</div>
                </div>
              </div>
              <div style={{...styles.miniCard, backgroundColor: '#FEF3C7'}}>
                <div style={styles.miniIcon}>⚡</div>
                <div>
                  <div style={styles.miniTitle}>Connected Inventory & Sales</div>
                  <div style={styles.miniText}>Every sale automatically updates your inventory in real time.</div>
                </div>
              </div>
              <div style={{...styles.miniCard, backgroundColor: '#D1FAE5'}}>
                <div style={styles.miniIcon}>📦</div>
                <div>
                  <div style={styles.miniTitle}>Secure & Reliable Records</div>
                  <div style={styles.miniText}>Keep accurate and trustworthy inventory data at all times.
</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sales Management Section */}
      <section style={{...styles.featureSection, backgroundColor: '#F9FAFB'}}>
        <div style={styles.container}>
          <div style={{...styles.featureGrid, ...styles.featureGridReverse}}>
            <div style={styles.featureCards}>
              <div style={{...styles.miniCard, backgroundColor: '#E0E7FF'}}>
                <div style={styles.miniIcon}>📊</div>
                <div>
                  <div style={styles.miniTitle}>Fast & Easy Sales</div>
                  <div style={styles.miniText}>Process sales quickly with a simple, user-friendly system.</div>
                </div>
              </div>
              <div style={{...styles.miniCard, backgroundColor: '#FEF3C7'}}>
                <div style={styles.miniIcon}>💰</div>
                <div>
                  <div style={styles.miniTitle}>Real-Time Payments</div>
                  <div style={styles.miniText}>Track payments instantly and stay updated on every transaction.</div>
                </div>
              </div>
              <div style={{...styles.miniCard, backgroundColor: '#D1FAE5'}}>
                <div style={styles.miniIcon}>📈</div>
                <div>
                  <div style={styles.miniTitle}>Organized Sales Records</div>
                  <div style={styles.miniText}>Access complete sales details anytime.</div>
                </div>
              </div>
            </div>
            <div style={styles.featureContent}>
              <h2 style={styles.featureTitle}>Sales Management</h2>
              <p style={styles.featureDescription}>
                Sell faster and stay organized with FinStock’s smart sales tools.
              </p>
              <ul style={styles.featureList}>
                {salesFeatures.map((feature, index) => (
                  <li key={index} style={styles.featureItem}>
                    <Check size={20} color="#10b981" style={styles.checkIcon} />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Analytics & Insights Section */}
      <section style={styles.featureSection}>
        <div style={styles.container}>
          <div style={styles.featureGrid}>
            <div style={styles.featureContent}>
              <h2 style={styles.featureTitle}>Analytics & Insights</h2>
              <p style={styles.featureDescription}>
                Understand your business performance with intelligent dashboards. 
                Track sales trends, monitor inventory performance, and 
                identify patterns to make smarter decisions for your business.
              </p>
              <ul style={styles.featureList}>
                {analyticsFeatures.map((feature, index) => (
                  <li key={index} style={styles.featureItem}>
                    <Check size={20} color="#10b981" style={styles.checkIcon} />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div style={styles.featureCards}>
              <div style={{...styles.miniCard, backgroundColor: '#E0E7FF'}}>
                <div style={styles.miniIcon}>📊</div>
                <div>
                  <div style={styles.miniTitle}>Sales Performance Insights</div>
                  <div style={styles.miniText}>See what’s selling and what drives your revenue.
</div>
                </div>
              </div>
              <div style={{...styles.miniCard, backgroundColor: '#FEF3C7'}}>
                <div style={styles.miniIcon}>💡</div>
                <div>
                  <div style={styles.miniTitle}>Smart Business Analytics</div>
                  <div style={styles.miniText}>Use data to guide smarter business decisions.</div>
                </div>
              </div>
              <div style={{...styles.miniCard, backgroundColor: '#D1FAE5'}}>
                <div style={styles.miniIcon}>📈</div>
                <div>
                  <div style={styles.miniTitle}>Inventory Insights</div>
                  <div style={styles.miniText}>Optimize stock levels with clear and simple analytics.</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer - matching LandingPage style */}
      <footer style={styles.footer}>
        <div style={styles.container}>
          <div style={styles.footerContent}>
            <div style={styles.logoContainer}>
              <div style={styles.logoIcon}>
                <img src={logo} alt="Logo" style={styles.logoImg} />
              </div>
              <span style={styles.logoText1}>FinStock</span>
            </div>
            <div style={styles.footerText}>
              © 2024 FinStock. All rights reserved | Privacy Policy | Terms of Service
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

const styles = {
  pageWrapper: {
    minHeight: '100vh',
    backgroundColor: 'white',
  },
  // Navigation styles matching LandingPage
  navContainer: {
    backgroundColor: 'white',
    color: '#0f172a',
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 50,
    width: '100%',
    boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.1)',
    transition: 'transform 0.3s ease-in-out',
  },
  navHidden: {
    transform: 'translateY(-100%)',
  },
  navWrapper: {
    maxWidth: '1280px',
    margin: '0 auto',
    padding: '0 1rem',
  },
  navContent: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: '4rem',
  },
  logoContainer: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
  },
  logoIcon: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImg: {
    width: '2rem',
    height: '2rem',
    objectFit: 'contain',
  },
  logoText: {
    fontWeight: 'bold',
    fontSize: '1.5rem',
    color: '#0f172a',
  },
  logoText1: {
    fontWeight: 'bold',
    fontSize: '1.5rem',
    color: '#9ca3af',
  },
  navMenu: {
    display: 'none',
    alignItems: 'center',
    gap: '2rem',
  },
  navLink: {
    color: '#0f172a',
    textDecoration: 'none',
    transition: 'color 0.3s',
    fontSize: '1rem',
    fontWeight: '500',
  },
  navLinkActive: {
    color: '#1e3a5f',
    textDecoration: 'none',
    fontWeight: '600',
  },
  btnPrimary: {
    backgroundColor: '#1e3a5f',
    color: 'white',
    padding: '0.625rem 1.5rem',
    borderRadius: '0.5rem',
    border: 'none',
    cursor: 'pointer',
    transition: 'background-color 0.3s',
    fontWeight: '500',
    fontSize: '1rem',
  },
  mobileMenuBtn: {
    background: 'none',
    border: 'none',
    color: '#0f172a',
    cursor: 'pointer',
    display: 'block',
  },
  mobileMenu: {
    paddingBottom: '1rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '0.75rem',
  },
  heroSection: {
    padding: '8rem 1rem 4rem 1rem',
    textAlign: 'center',
    backgroundColor: 'white',
    marginTop: '4rem',
  },
  container: {
    maxWidth: '1280px',
    margin: '0 auto',
    padding: '0 1rem',
  },
  heroTitle: {
    fontSize: '2.5rem',
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: '1rem',
    lineHeight: '1.2',
  },
  highlight: {
    color: '#1e3a5f',
  },
  heroDescription: {
    color: '#4b5563',
    fontSize: '1.125rem',
    lineHeight: '1.6',
    maxWidth: '700px',
    margin: '0 auto',
  },
  featureSection: {
    padding: '4rem 0',
    backgroundColor: 'white',
  },
  featureGrid: {
    display: 'grid',
    gap: '3rem',
    alignItems: 'center',
  },
  featureGridReverse: {
    direction: 'ltr',
  },
  featureContent: {
    maxWidth: '600px',
  },
  featureTitle: {
    fontSize: '2rem',
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: '1rem',
  },
  featureDescription: {
    color: '#4b5563',
    lineHeight: '1.8',
    marginBottom: '1.5rem',
  },
  featureList: {
    listStyle: 'none',
    padding: 0,
    margin: 0,
  },
  featureItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.75rem',
    marginBottom: '0.75rem',
    color: '#374151',
  },
  checkIcon: {
    flexShrink: 0,
  },
  featureCards: {
    display: 'flex',
    flexDirection: 'column',
    gap: '1rem',
  },
  miniCard: {
    padding: '1.25rem',
    borderRadius: '0.75rem',
    display: 'flex',
    alignItems: 'center',
    gap: '1rem',
    boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
  },
  miniIcon: {
    fontSize: '2rem',
    flexShrink: 0,
  },
  miniTitle: {
    fontWeight: 'bold',
    color: '#0f172a',
    marginBottom: '0.25rem',
  },
  miniText: {
    fontSize: '0.875rem',
    color: '#6b7280',
  },
  // Footer styles matching LandingPage
  footer: {
    backgroundColor: '#1e3a5f',
    color: 'white',
    padding: '2rem 0',
    width: '100%',
  },
  footerContent: {
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: '1rem',
  },
  footerText: {
    fontSize: '0.875rem',
    color: '#9ca3af',
    textAlign: 'center',
  },
};

// Media query handling
if (window.innerWidth >= 768) {
  styles.navMenu.display = 'flex';
  styles.mobileMenuBtn.display = 'none';
  styles.heroTitle.fontSize = '3rem';
  styles.featureGrid.gridTemplateColumns = 'repeat(2, 1fr)';
  styles.footerContent.flexDirection = 'row';
  styles.footerText.textAlign = 'left';
}
