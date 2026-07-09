# FinStock CSS Best Practices Guide

## Overview

This guide provides standards and best practices for styling the FinStock application with a focus on responsive design, maintainability, and performance.

## File Organization

### CSS File Structure

```
client/src/
├── responsive-utilities.css      # Global responsive utilities
├── index.css                      # Base styles & CSS resets
├── App.css                        # App-level styles
├── pages/
│   ├── landing page/
│   │   └── LandingPage.css       # Landing page specific
│   ├── login/
│   │   ├── Login.css
│   │   ├── GetStarted.css
│   │   └── ForgotPassword.css
│   └── owner/
│       └── CSS/
│           └── CSS.css           # Dashboard styles
└── components/
    ├── Header.css
    ├── Sidebar.css
    └── ... (component styles)
```

### Import Order

Always import in this order:

```css
/* 1. CSS Reset */
@import 'index.css';

/* 2. Responsive Utilities */
@import 'responsive-utilities.css';

/* 3. Component Styles */
@import 'components/Button.css';

/* 4. Page Styles */
@import 'pages/Dashboard.css';
```

## CSS Variables

### Predefined Variables

```css
:root {
  /* Colors */
  --primary: #1e3a5f;
  --secondary: #facc15;
  --danger: #ef4444;
  --success: #10b981;
  --warning: #f59e0b;
  --info: #3b82f6;
  
  /* Light Mode */
  --bg-primary: #ffffff;
  --bg-secondary: #f9fafb;
  --text-primary: #111827;
  --text-secondary: #6b7280;
  --border-color: #e5e7eb;
  
  /* Breakpoints */
  --sm: 640px;
  --md: 768px;
  --lg: 1024px;
  --xl: 1280px;
  --2xl: 1536px;
  
  /* Spacing/Sizes */
  --radius-sm: 4px;
  --radius-md: 8px;
  --radius-lg: 12px;
  
  /* Shadows */
  --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.05);
  --shadow-md: 0 4px 6px rgba(0, 0, 0, 0.07);
  --shadow-lg: 0 10px 15px rgba(0, 0, 0, 0.1);
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg-primary: #1f2937;
    --bg-secondary: #374151;
    --text-primary: #f3f4f6;
    --text-secondary: #d1d5db;
    --border-color: #4b5563;
  }
}
```

## Responsive Design Patterns

### 1. Mobile-First Approach

✅ **DO:**
```css
/* Mobile (base styles) */
.component {
  font-size: 14px;
  padding: 1rem;
  width: 100%;
}

/* Tablet */
@media (min-width: 768px) {
  .component {
    font-size: 16px;
    width: 50%;
  }
}
```

❌ **DON'T:**
```css
/* Desktop first */
.component {
  width: 50%;
  font-size: 16px;
}

@media (max-width: 768px) {
  .component {
    width: 100%;
    font-size: 14px;
  }
}
```

### 2. Fluid Sizing with clamp()

✅ **DO:**
```css
/* Title scales from 24px to 40px */
h1 {
  font-size: clamp(1.5rem, 4vw, 2.5rem);
  padding: clamp(1rem, 2vw, 2rem);
}

/* Responsive gap scales from 1rem to 2rem */
.grid {
  gap: clamp(1rem, 2vw, 2rem);
}
```

❌ **DON'T:**
```css
/* Digital snap (no smooth scaling) */
h1 {
  font-size: 16px;
}

@media (min-width: 768px) {
  h1 {
    font-size: 24px;
  }
}

@media (min-width: 1024px) {
  h1 {
    font-size: 32px;
  }
}
```

### 3. Viewport-Relative Units

✅ **DO:**
```css
.container {
  width: 90vw;
  max-width: 1200px;
  padding: 0 clamp(1rem, 2vw, 3rem);
}

.hero {
  height: clamp(200px, 50vh, 400px);
}
```

❌ **DON'T:**
```css
/* With 100vw - causes horizontal scroll */
.container {
  width: 100vw;
  padding: 20px;
}

/* Fixed heights */
.hero {
  height: 300px;
}
```

### 4. Responsive Grids

✅ **DO:**
```css
/* Auto-fit grid that adapts */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: clamp(1rem, 2vw, 2rem);
}

/* Or explicit breakpoint-based */
.grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;
}

@media (min-width: 768px) {
  .grid {
    grid-template-columns: repeat(2, 1fr);
    gap: 1.5rem;
  }
}

@media (min-width: 1024px) {
  .grid {
    grid-template-columns: repeat(4, 1fr);
    gap: 2rem;
  }
}
```

❌ **DON'T:**
```css
/* Hardcoded multi-column on all sizes */
.grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 20px;
}
```

### 5. Flexbox Responsiveness

✅ **DO:**
```css
/* Stack on mobile */
.flex-container {
  display: flex;
  flex-direction: column;
  gap: clamp(0.75rem, 1.5vw, 1.5rem);
}

/* Row on larger screens */
@media (min-width: 768px) {
  .flex-container {
    flex-direction: row;
    justify-content: space-between;
    align-items: center;
  }
}
```

❌ **DON'T:**
```css
/* Force row on all sizes */
.flex-container {
  display: flex;
  flex-direction: row;
  gap: 20px;
}
```

## Accessibility Requirements

### 1. Focus States

✅ **Always define focus states:**
```css
button:focus,
a:focus,
input:focus,
select:focus,
textarea:focus {
  outline: 2px solid #3b82f6;
  outline-offset: 2px;
}

/* Remove default outline only if providing custom */
button:focus-visible {
  outline: 2px solid #3b82f6;
}
```

### 2. Reduced Motion Support

✅ **DO:**
```css
/* Animations by default */
.component {
  transition: all 0.3s ease;
}

/* Disable for users who prefer reduced motion */
@media (prefers-reduced-motion: reduce) {
  .component {
    transition: none;
  }
  
  * {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
  }
}
```

### 3. High Contrast Mode

✅ **DO:**
```css
@media (prefers-contrast: more) {
  button {
    border: 2px solid currentColor;
    font-weight: 700;
  }
  
  .header {
    border-bottom: 2px solid;
  }
}
```

### 4. Dark Mode

✅ **DO:**
```css
/* Light mode (default) */
.component {
  background: white;
  color: #111827;
}

/* Dark mode */
@media (prefers-color-scheme: dark) {
  .component {
    background: #1f2937;
    color: #f3f4f6;
  }
}
```

## Touch Optimization

### Touch Targets

✅ **Minimum 44-48px touch targets:**

```css
button, a, [role="button"] {
  min-height: 44px;
  min-width: 44px;
  padding: clamp(10px, 1.5vw, 12px);
}

/* Input fields */
input, select, textarea {
  min-height: 44px;
  font-size: 16px; /* Prevents zoom on iOS */
  padding: 12px;
}
```

### Touch Feedback

✅ **DO:**
```css
/* Remove default tap color */
* {
  -webkit-tap-highlight-color: transparent;
  -webkit-touch-callout: none;
}

/* Custom active state */
button:active {
  background: #d97706;
  transform: scale(0.98);
}

/* Smooth scrolling */
.scrollable {
  -webkit-overflow-scrolling: touch;
}
```

### Input Focus

✅ **DO:**
```css
/* Prevent zoom on input focus (iOS) */
input, select, textarea {
  font-size: 16px;
}

input:focus {
  font-size: 16px;
}
```

## Performance Best Practices

### 1. CSS Selectors

✅ **DO:**
```css
/* Specific, performant selectors */
.button-primary { }
#hero-section { }
.navigation-item { }
```

❌ **DON'T:**
```css
/* Too complex */
body > div > section > div > p { }

/* Global selectors */
* { margin: 0; }
div { padding: 20px; }
```

### 2. Vendor Prefixes

✅ **Only add when needed:**
```css
/* Modern browsers support without prefix */
display: grid;
display: flex;

/* Include prefix only when necessary */
-webkit-overflow-scrolling: touch;
-webkit-touch-callout: none;
```

### 3. Images

✅ **DO:**
```css
img {
  max-width: 100%;
  height: auto;
  display: block;
}

/* Responsive with aspect ratio */
.image-container {
  aspect-ratio: 16 / 9;
  width: 100%;
  overflow: hidden;
}

img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
```

### 4. Animations

✅ **DO:**
```css
/* Use transforms (GPU accelerated) */
.element {
  transition: transform 0.3s ease, opacity 0.3s ease;
}

.element:hover {
  transform: translate(0, -4px);
  opacity: 0.8;
}
```

❌ **DON'T:**
```css
/* Animating expensive properties */
.element {
  transition: width 0.3s, height 0.3s, padding 0.3s;
}

.element:hover {
  width: 200px;
  height: 200px;
  padding: 20px;
}
```

## Table Conversion (Mobile)

### Desktop Table
```html
<table class="responsive-table">
  <thead>
    <tr>
      <th>Name</th>
      <th>Email</th>
      <th>Status</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td data-header="Name">John Doe</td>
      <td data-header="Email">john@example.com</td>
      <td data-header="Status">Active</td>
    </tr>
  </tbody>
</table>
```

### CSS Transforms
```css
/* Desktop: Normal table */
.responsive-table {
  width: 100%;
}

/* Mobile: Card view */
@media (max-width: 767px) {
  table, thead, tbody, tr, td {
    display: block;
  }
  
  thead {
    display: none;
  }
  
  tr {
    margin-bottom: 1rem;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
  }
  
  td {
    display: flex;
    justify-content: space-between;
    padding: 0.75rem;
    border-bottom: 1px solid #f3f4f6;
  }
  
  td:before {
    content: attr(data-header);
    font-weight: 600;
    color: #1f2937;
  }
}
```

## Form Best Practices

### Field Spacing

✅ **DO:**
```css
.form-group {
  margin-bottom: clamp(1rem, 2vw, 1.5rem);
}

.form-label {
  display: block;
  margin-bottom: 0.5rem;
  font-weight: 500;
}

.form-input {
  width: 100%;
  padding: clamp(10px, 1.5vw, 12px) clamp(12px, 2vw, 16px);
  border: 1px solid #d1d5db;
  border-radius: 6px;
  font-size: 16px;
}
```

### Error States

✅ **DO:**
```css
.form-input.error {
  border-color: #ef4444;
  background: #fef2f2;
}

.form-error {
  color: #dc2626;
  font-size: 0.875rem;
  margin-top: 0.25rem;
}
```

## Common Mistakes to Avoid

| ❌ Mistake | ✅ Solution |
|-----------|------------|
| Using `width: 100vw` | Use `width: 90vw` or `width: 100%` |
| Fixed `position: fixed` on mobile | Use media query to apply only on desktop |
| Hardcoded pixel sizes | Use `clamp()` for fluid sizing |
| Skipping touch targets | Ensure min 44px for all clickable elements |
| Not testing on devices | Always test on real mobile devices |
| Desktop-first only | Start with mobile-first approach |
| Forgetting `font-size: 16px` on inputs | Prevents iOS zoom on focus |
| No focus indicators | Always define `:focus` states |
| Ignoring prefers-reduced-motion | Disable animations for users who request it |
| Complex media query nesting | Keep layout changes clear and understandable |

## Testing Checklist

### Before Committing

- [ ] Tested on mobile (< 480px)
- [ ] Tested on tablet (480px - 768px)
- [ ] Tested on desktop (> 768px)
- [ ] No horizontal scroll on any device
- [ ] Touch targets are ≥ 44px
- [ ] Focus indicators visible
- [ ] Animations work with prefers-reduced-motion
- [ ] Dark mode looks correct
- [ ] Images are optimized
- [ ] Page load time acceptable
- [ ] No console errors

## Resources

- [MDN: Responsive Design](https://developer.mozilla.org/en-US/docs/Learn/CSS/CSS_layout/Responsive_Design)
- [MDN: CSS Grid](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_Grid_Layout)
- [MDN: Flexbox](https://developer.mozilla.org/en-US/docs/Web/CSS/flexbox)
- [Web.Dev: Responsive Design](https://web.dev/responsive-web-design-basics/)
- [MDN: Touch Events](https://developer.mozilla.org/en-US/docs/Web/API/Touch_events)
- [WCAG 2.1 Guidelines](https://www.w3.org/WAI/WCAG21/quickref/)
