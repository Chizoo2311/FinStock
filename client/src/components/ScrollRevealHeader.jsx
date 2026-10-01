import { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import './ScrollRevealHeader.css';

export default function ScrollRevealHeader({ className = '', children, ...props }) {
  const headerRef = useRef(null);
  const spacerRef = useRef(null);
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    const header = headerRef.current;
    const spacer = spacerRef.current;
    let previousY = Math.max(0, window.scrollY);
    let directionY = previousY;
    let direction = 0;
    let floating = false;
    let visible = false;
    let frame = 0;

    const update = () => {
      frame = 0;
      const y = Math.max(0, window.scrollY);
      const height = header.offsetHeight;
      const anchor = (floating ? spacer : header).getBoundingClientRect().top + y;
      const delta = y - previousY;
      const nextDirection = Math.sign(delta);
      if (nextDirection && nextDirection !== direction) {
        direction = nextDirection;
        directionY = previousY;
      }
      if (y <= anchor + height) {
        floating = false;
        visible = false;
        spacer.style.display = 'none';
        header.removeAttribute('data-floating');
        header.removeAttribute('data-revealed');
      } else {
        if (!floating) {
          spacer.style.height = `${height}px`;
          spacer.style.display = 'block';
          floating = true;
        }
        if (Math.abs(y - directionY) >= 8) visible = direction < 0;
        const bounds = spacer.getBoundingClientRect();
        spacer.style.height = `${height}px`;
        header.style.setProperty('--reveal-left', `${bounds.left}px`);
        header.style.setProperty('--reveal-width', `${bounds.width}px`);
        header.dataset.floating = 'true';
        header.dataset.revealed = String(visible);
      }
      previousY = y;
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    const revealForKeyboard = () => {
      if (floating) {
        visible = true;
        header.dataset.revealed = 'true';
      }
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(header);
    observer.observe(header.parentElement);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    header.addEventListener('focusin', revealForKeyboard);
    update();
    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      header.removeEventListener('focusin', revealForKeyboard);
      spacer.style.display = 'none';
      header.removeAttribute('data-floating');
      header.removeAttribute('data-revealed');
    };
  }, [pathname]);

  return (
    <>
      <div ref={spacerRef} className="scroll-header-spacer" aria-hidden="true" />
      <header {...props} ref={headerRef} className={`${className} scroll-reveal-header`}>
        {children}
      </header>
    </>
  );
}
