import { useNavigate } from 'react-router-dom';
import { PermissionDeniedState } from './SystemState';

// Shows a page only to someone whose permissions include it. Hiding the menu link is not enough: without this,
// typing the page address opened the screen anyway.
export default function PageAccess({ allowed, home, children }) {
  const navigate = useNavigate();
  if (allowed) return children;
  return (
    <div className="system-state-page system-state-in-page">
      <PermissionDeniedState
        onHome={home ? () => navigate(home, { replace: true }) : undefined}
        onBack={() => navigate(-1)}
      />
    </div>
  );
}
