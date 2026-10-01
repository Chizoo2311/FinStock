import { useState } from 'react';

export default function useOutsidePieTooltip() {
  const [position, setPosition] = useState(undefined);
  const onMove = (slice, _index, event) => {
    const bounds = event?.currentTarget?.closest('svg')?.getBoundingClientRect();
    if (!bounds) return;
    const width = 220;
    const height = 90;
    const gap = 10;
    const left = gap - bounds.left;
    const right = window.innerWidth - bounds.left - gap;
    const top = gap - bounds.top;
    const bottom = window.innerHeight - bounds.top - gap;
    const clampX = (x) => Math.max(left, Math.min(x, right - width));
    const clampY = (y) => Math.max(top, Math.min(y, bottom - height));
    const pointerX = event.clientX - bounds.left;
    const pointerY = event.clientY - bounds.top;
    const onRight = pointerX >= slice.cx;
    const side = (rightSide) => ({
      x: rightSide ? slice.cx + slice.outerRadius + gap : slice.cx - slice.outerRadius - gap - width,
      y: clampY(pointerY - height / 2)
    });
    const above = { x: clampX(pointerX - width / 2), y: clampY(slice.cy - slice.outerRadius - gap - height) };
    const below = { x: clampX(pointerX - width / 2), y: clampY(slice.cy + slice.outerRadius + gap) };
    const candidates = [side(onRight), ...(pointerY < slice.cy ? [above, below] : [below, above]), side(!onRight)];
    const fits = (point) => point.x >= left && point.x + width <= right && point.y >= top && point.y + height <= bottom;
    const clearsCenter = (point) => point.x + width <= slice.cx - 35 || point.x >= slice.cx + 35 || point.y + height <= slice.cy - 30 || point.y >= slice.cy + 30;
    // Allow crossing card boundaries; only the viewport constrains the tooltip.
    const chosen = candidates.find((point) => fits(point) && clearsCenter(point)) || { x: clampX(pointerX - width / 2), y: top };
    const { x, y } = chosen;
    setPosition({ x: bounds.left + x, y: bounds.top + y });
  };
  return {
    pieEvents: { onMouseEnter: onMove, onMouseMove: onMove },
    tooltipProps: {
      portal: typeof document === 'undefined' ? undefined : document.body,
      isAnimationActive: false,
      allowEscapeViewBox: { x: true, y: true },
      wrapperStyle: { position: 'fixed', left: position?.x ?? 0, top: position?.y ?? 0, zIndex: 2000, width: 220, pointerEvents: 'none' }
    }
  };
}
