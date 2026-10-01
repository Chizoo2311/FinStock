import { MoreHorizontal } from 'lucide-react';
import './ActionMenuButton.css';

export default function ActionMenuButton({ expanded, label, onClick }) {
  return (
    <button
      type="button"
      className="shared-action-menu-button"
      aria-label={label}
      aria-haspopup="menu"
      aria-expanded={expanded}
      onClick={(event) => {
        event.stopPropagation();
        onClick(event);
      }}
    >
      <MoreHorizontal size={18} />
    </button>
  );
}
