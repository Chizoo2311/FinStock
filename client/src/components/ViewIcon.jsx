import { Eye } from 'lucide-react';
import './ViewIcon.css';

// Match Inventory Status wherever a record can be viewed.
export default function ViewIcon() {
  return <Eye className="finstock-view-icon" size={16} strokeWidth={2} aria-hidden="true" />;
}
