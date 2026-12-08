import { lazy, Suspense, useEffect } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { CalendarDays, Building2, RefreshCw } from 'lucide-react';
import DashboardLayout from '@/components/layout/DashboardLayout';
import { ConnectedObligacionesOverview } from '@/components/obligaciones/ConnectedObligacionesOverview';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useEmpresaCliente } from '@/hooks/useEmpresaCliente';
import { useEmpresaContext } from '@/hooks/useEmpresaContext';
import { obligationsV2Enabled } from '@/lib/obligationFeature';
import { useClientOnboardingTour } from '@/hooks/useClientOnboardingTour';

const ClientOnboardingTour = lazy(() => import('@/components/dashboard/ClientOnboardingTour'));

export default function Pendientes() {
  const { user, role, loading } = useAuth();
  const { selectedEmpresaId } = useEmpresaContext();
  const navigate = useNavigate();
  const tour = useClientOnboardingTour();
  const cliente = useEmpresaCliente();
  useEffect(() => { if (!loading && !user) navigate('/auth'); }, [loading,user,navigate]);
  if (!obligationsV2Enabled) return <Navigate to="/dashboard" replace />;
  if (loading || !user) return <p role="status" className="p-8">Cargando acceso…</p>;
  const empresaId = role === 'cliente' ? cliente.empresa?.id : selectedEmpresaId !== 'all' ? selectedEmpresaId : null;
  return <DashboardLayout currentPage="/pendientes" onReopenTour={tour.isCliente ? tour.openTour : undefined}>
    <div className="max-w-5xl mx-auto space-y-5">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"><div><h1 className="font-heading text-3xl font-semibold normal-case">Pendientes</h1><p className="text-sm text-muted-foreground mt-1">Qué necesita atención, quién lo atiende y qué falta.</p></div><Button variant="outline" onClick={() => navigate('/calendario')}><CalendarDays className="h-4 w-4 mr-2" />Ver calendario</Button></header>
      {!role ? <p role="alert" className="text-sm">Tu cuenta necesita un rol asignado. Contacta al administrador.</p> : role === 'cliente' && cliente.isPending ? <p role="status" className="text-sm">Buscando tu empresa…</p> : cliente.isError && role === 'cliente' ? <div role="alert" className="border rounded-lg p-6 space-y-3"><p>No pudimos cargar tu empresa.</p><Button variant="outline" onClick={() => void cliente.refetch()}><RefreshCw className="h-4 w-4 mr-2" />Reintentar</Button></div> : empresaId ? <ConnectedObligacionesOverview key={`${user.id}:${empresaId}`} empresaId={empresaId} /> : <div className="border rounded-lg p-6 space-y-2"><Building2 className="h-6 w-6 text-muted-foreground" /><h2 className="text-lg font-medium">{role === 'cliente' ? 'Tu empresa todavía no está asignada' : 'Selecciona una empresa'}</h2><p className="text-sm text-muted-foreground">{role === 'cliente' ? 'Contacta a tu consultor para vincular tu cuenta y consultar tus pendientes.' : 'Usa el selector de empresa para revisar sus obligaciones.'}</p></div>}
    </div>
    {tour.isCliente && <Suspense fallback={null}><ClientOnboardingTour isOpen={tour.open} onClose={tour.close} /></Suspense>}
  </DashboardLayout>;
}
