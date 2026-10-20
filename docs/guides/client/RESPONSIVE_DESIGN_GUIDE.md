# FinStock Frontend - Responsive Design Guide

## Overview

This document outlines the responsive design system implemented across the FinStock frontend application. All components are built with a **mobile-first approach** ensuring optimal experience across all devices.

## Breakpoints

FinStock uses the following responsive breakpoints:

| Device | Breakpoint | Use Case |
|--------|-----------|----------|
| **Extra Small** | < 320px | Legacy mobile phones |
| **Small** | 320px - 640px | Mobile phones |
| **Small-Medium** | 641px - 768px | Large phones/small tablets |
| **Medium** | 768px - 1024px | Tablets |
| **Large** | 1025px - 1280px | Tablets/small laptops |
| **XL** | 1281px - 1536px | Desktops |
| **2XL** | > 1536px | Large desktops, TVs |

## Mobile-First Development

All styles start with mobile defaults, then enhance for larger screens:

```css
/* Mobile (base) */
.component {
  padding: 1rem;
  font-size: 14px;
}

/* Tablet */
@media (min-width: 768px) {
  .component {
    padding: 1.5rem;
    font-size: 16px;
  }
}

/* Desktop */
@media (min-width: 1024px) {
  .component {
    padding: 2rem;
    font-size: 18px;
  }
}
```

## Responsive Typography

Use `clamp()` for fluid typography that scales between breakpoints:

```css
/* Scales between 1.5rem on mobile and 2.5rem on desktop */
h1 {
  font-size: clamp(1.5rem, 4vw, 2.5rem);
}

/* Scales between 0.9rem on mobile and 1.125rem on desktop */
p {
  font-size: clamp(0.9rem, 2vw, 1.125rem);
}
```

### Predefined Responsive Font Sizes

- `.responsive-text`: 0.875rem - 1.125rem
- `.responsive-text-sm`: 0.75rem - 0.875rem
- `.responsive-text-lg`: 1rem - 1.25rem
- `.responsive-text-xl`: 1.25rem - 1.5rem
- `.responsive-text-2xl`: 1.5rem - 2rem
- `.responsive-text-3xl`: 2rem - 2.5rem

## Responsive Spacing

Use `clamp()` for fluid spacing:

```css
/* Scales between 1rem and 2rem with viewport width */
padding: clamp(1rem, 2vw, 2rem);
margin: clamp(0.5rem, 1.5vw, 1.5rem);
gap: clamp(0.75rem, 2vw, 1.5rem);
```

## Responsive Grids

### 1-2-3 Column Grid
Stacks on mobile, 2 columns on tablet, 3 on desktop:

```html
<div class="responsive-grid-1-2-3">
  <div>Item 1</div>
  <div>Item 2</div>
  <div>Item 3</div>
</div>
```

### 1-2 Column Grid
Stacks on mobile, 2 columns on tablet+:

```html
<div class="responsive-grid-1-2">
  <div>Item 1</div>
  <div>Item 2</div>
</div>
```

### 1-2-3-4 Column Grid
Stacks on mobile, 2 on tablet, 3 on laptop, 4 on desktop:

```html
<div class="responsive-grid-1-2-3-4">
  <div>Item 1</div>
  <div>Item 2</div>
  <div>Item 3</div>
  <div>Item 4</div>
</div>
```

## Responsive Display Utilities

Hide/show content based on device:

```html
<!-- Only show on mobile -->
<div class="mobile-only">Mobile content</div>

<!-- Only show on tablet -->
<div class="tablet-only">Tablet content</div>

<!-- Only show on desktop -->
<div class="desktop-only">Desktop content</div>

<!-- Hide on mobile -->
<div class="hide-mobile">Hidden on mobile</div>

<!-- Hide on tablet -->
<div class="hide-tablet">Hidden on tablet</div>

<!-- Hide on desktop -->
<div class="hide-desktop">Hidden on desktop</div>
```

## Responsive Images

### Responsive Images
```html
<img src="image.png" class="responsive-img">
```

### Aspect Ratio
```html
<!-- 1:1 Square -->
<img src="image.png" class="responsive-img-aspect-1-1">

<!-- 16:9 Widescreen -->
<img src="image.png" class="responsive-img-aspect-16-9">
```

## Responsive Containers

```html
<!-- Max-width container that grows with viewport -->
<div class="responsive-container">
  Content
</div>
```

Container max-widths:
- 640px (small)
- 768px (medium)
- 1024px (large)
- 1280px (xl)

## Responsive Forms

```html
<form>
  <div class="responsive-form-group">
    <label for="email">Email</label>
    <input 
      type="email" 
      id="email" 
      class="responsive-form-input"
      placeholder="Enter your email"
    >
  </div>
</form>
```

Form inputs automatically:
- Scale padding based on viewport
- Ensure 44px+ touch targets
- Show 16px+ fonts to prevent zoom

## Responsive Tables

```html
<div class="responsive-table-wrapper">
  <table class="responsive-table">
    <thead>
      <tr>
        <th>Header 1</th>
        <th>Header 2</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td data-header="Header 1">Data 1</td>
        <td data-header="Header 2">Data 2</td>
      </tr>
    </tbody>
  </table>
</div>
```

On mobile (< 768px):
- Tables automatically convert to card view
- Each row becomes a card
- Headers display as labels using `data-header` attribute
- Horizontally scrollable as fallback

## Responsive Modals

```html
<div class="responsive-modal">
  Modal content
</div>
```

- Mobile: ~90% viewport width
- Tablet+: ~85% viewport width
- Max width: 500-600px

## Touch Optimization

Automatic optimizations for touch devices:

```css
/* Ensures minimum 44-48px touch targets */
button, a, .clickable {
  min-height: 48px;
  min-width: 48px;
}

/* Prevents zoom on input focus */
input, select, textarea {
  font-size: 16px;
  padding: 12px;
}

/* Remove tap highlight */
* {
  -webkit-tap-highlight-color: transparent;
  -webkit-touch-callout: none;
}

/* Enable momentum scrolling */
.scrollable {
  -webkit-overflow-scrolling: touch;
}
```

## Accessibility

### Reduced Motion
Respects `prefers-reduced-motion` preference:

```css
@media (prefers-reduced-motion: reduce) {
  * {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

### High Contrast
Enhanced borders and colors in high contrast mode:

```css
@media (prefers-contrast: more) {
  button {
    border: 2px solid currentColor;
  }
}
```

### Screen Readers
```html
<!-- Hide from visual users, show to screen readers -->
<span class="sr-only">Screen reader text</span>
```

## Dark Mode Support

Automatic dark mode adjustments:

```css
@media (prefers-color-scheme: dark) {
  .content {
    background: #1f2937;
    color: #f3f4f6;
  }
}
```

## CSS Custom Properties (Variables)

```css
:root {
  --primary-blue: #1e3a5f;
  --secondary-yellow: #facc15;
  --sm: 640px;
  --md: 768px;
  --lg: 1024px;
  --xl: 1280px;
}

/* Usage */
@media (min-width: var(--md)) {
  /* tablet and up */
}
```

## Flexible Sizing with `clamp()`

### Syntax
```css
property: clamp(MIN, PREFERRED, MAX);
```

- **MIN**: Minimum value
- **PREFERRED**: Preferred value (relative unit like vw)
- **MAX**: Maximum value

### Examples
```css
/* Font size: min 14px, preferred 2vw, max 18px */
font-size: clamp(14px, 2vw, 18px);

/* Width: min 200px, preferred 50vw, max 600px */
width: clamp(200px, 50vw, 600px);

/* Padding: min 1rem, preferred 2vw, max 3rem */
padding: clamp(1rem, 2vw, 3rem);
```

## Responsive Components

### Responsive Button
```html
<button class="responsive-button">Click me</button>
```

- Scales padding and font-size
- Ensures 44px+ minimum touch target
- Smooth hover effects

### Responsive Flexbox
```html
<!-- Stack on mobile, row on tablet+ -->
<div class="responsive-flex-column-row">
  <div>Item 1</div>
  <div>Item 2</div>
</div>
```

### Responsive Width
```html
<!-- Full width on mobile, 50% on desktop -->
<div class="w-desktop-1-2">50% on desktop</div>

<!-- Full width on mobile, 33% on desktop -->
<div class="w-desktop-1-3">33% on desktop</div>

<!-- Full width on mobile, 25% on desktop -->
<div class="w-desktop-1-4">25% on desktop</div>
```

## Testing Responsive Design

### DevTools Media Queries
1. Open Chrome DevTools (F12)
2. Click device icon in top-left
3. Select device or custom dimensions
4. Rotate between portrait/landscape

### Viewport Sizes to Test
- 320px (iPhone SE)
- 375px (iPhone XS)
- 768px (iPad)
- 1024px (iPad Pro)
- 1440px (Desktop)
- 1920px (Large Desktop)

### Real Device Testing
Always test on actual devices for accurate touch and performance feedback.

## Common Patterns

### Responsive Hero Section
```html
<section class="hero-section">
  <div class="container">
    <h1 class="responsive-text-3xl">Title</h1>
    <p class="responsive-text">Description</p>
  </div>
</section>
```

### Responsive Card Grid
```html
<div class="responsive-grid-1-2-3">
  <div class="responsive-border responsive-shadow">
    Card content
  </div>
  <!-- More cards -->
</div>
```

### Responsive Navigation
```html
<nav class="responsive-flex-between">
  <div class="logo">Logo</div>
  <ul class="nav-menu">
    <li><a href="#">Link 1</a></li>
    <li><a href="#">Link 2</a></li>
  </ul>
</nav>
```

## Browser Support

- Chrome/Edge: Full support
- Firefox: Full support
- Safari: Full support (iOS 12+)
- IE11: Limited support (no `clamp()`, CSS variables)

## Performance Tips

1. Use `clamp()` instead of multiple media queries
2. Use CSS Grid and Flexbox for layouts
3. Minimize media queries by grouping
4. Use viewport-relative units (vw, vh)
5. Lazy load images with `loading="lazy"`
6. Use WebP with fallbacks for images

## Resources

- [MDN: Responsive Design](https://developer.mozilla.org/en-US/docs/Learn/CSS/CSS_layout/Responsive_Design)
- [MDN: Mobile First](https://developer.mozilla.org/en-US/docs/Mobile/Viewport_meta_tag)
- [Tailwind CSS Responsive Design](https://tailwindcss.com/docs/responsive-design)
- [CSS Tricks: Complete Guide to CSS Grid](https://css-tricks.com/snippets/css/complete-guide-grid/)

## Getting Help

For responsive design questions:
1. Check this guide first
2. Review existing components
3. Test in DevTools
4. Refer to CSS specifications
