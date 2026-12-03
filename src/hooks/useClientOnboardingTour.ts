import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';

/**
 * Estado del tutorial guiado del cliente: se abre automáticamente la primera vez
 * y puede reabrirse navegando con `state: { reopenTour: true }`.
 */
export function useClientOnboardingTour() {
  const { user, role, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const reopenRequested = (location.state as { reopenTour?: boolean } | null)?.reopenTour === true;

  useEffect(() => {
    if (loading || !user || role !== 'cliente') return;
    if (!localStorage.getItem(`compliance_onboarding_done_${user.id}`)) setOpen(true);
  }, [user, role, loading]);

  useEffect(() => {
    if (!reopenRequested) return;
    setOpen(true);
    navigate(location.pathname, { replace: true, state: {} });
  }, [reopenRequested, location.pathname, navigate]);

  const close = () => {
    if (user) localStorage.setItem(`compliance_onboarding_done_${user.id}`, 'true');
    setOpen(false);
  };

  return { open, openTour: () => setOpen(true), close, isCliente: role === 'cliente' };
}
