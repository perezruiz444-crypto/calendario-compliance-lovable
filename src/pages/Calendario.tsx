import { buildCalendarIcs, type CalendarExportItem } from '@/lib/calendarIcs';
import { obligationOverviewClient } from '@/hooks/useObligationOverview';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import DashboardLayout from '@/components/layout/DashboardLayout';
import DashboardCalendar from '@/components/dashboard/DashboardCalendar';
import { useEmpresaContext } from '@/hooks/useEmpresaContext';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { Building2, Download } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
const TareaDetailSheet = lazy(() => import('@/components/tareas/TareaDetailSheet'));

export default function Calendario() {
  const { user, role, loading } = useAuth();
  const { selectedEmpresaId, setSelectedEmpresaId } = useEmpresaContext();
  const navigate = useNavigate();
  const [empresaCliente, setEmpresaCliente] = useState<string | null>(null);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!loading && !user) navigate('/auth');
  }, [user, loading, navigate]);

  const isCliente = role === 'cliente';
  const { data: acceso, isError: empresasError } = useQuery({
    queryKey: ['empresas-calendario', user?.id, role],
    enabled: !!user && !!role,
    queryFn: async () => {
      const { data, error } = await supabase.from('empresas').select('id, razon_social').order('razon_social');
      if (error) throw error;
      if (!isCliente || data.length <= 1) return { empresas: data, principal: data[0]?.id };
      const { data: perfil, error: perfilError } = await supabase.from('profiles')
        .select('empresa_id').eq('id', user!.id).maybeSingle();
      if (perfilError) throw perfilError;
      return { empresas: data, principal: perfil?.empresa_id };
    },
  });
  const empresas = acceso?.empresas ?? [];
  const empresaFiltrada = isCliente
    ? empresas.find(empresa => empresa.id === empresaCliente)?.id ?? acceso?.principal ?? null
    : selectedEmpresaId ?? 'all';

  const [exportItems, setExportItems] = useState<CalendarExportItem[] | null>(null);
  const [exporting, setExporting] = useState(false);
  const itemsFiltrados = empresaFiltrada === 'all'
    ? exportItems
    : exportItems?.filter(item => item.empresaId === empresaFiltrada);
  const exportCalendar = async () => {
    if (!itemsFiltrados?.length || exporting) return;
    setExporting(true);
    try {
      const { data, error } = await obligationOverviewClient.rpc('dias_recordatorio_calendario',
        empresaFiltrada && empresaFiltrada !== 'all' ? { p_empresa_id: empresaFiltrada } : {});
      if (error) throw error;
      const ics = buildCalendarIcs(itemsFiltrados, data ?? []);
      const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'obligaciones-pendientes.ics';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.error('No pudimos exportar el calendario con sus recordatorios. Intenta de nuevo.');
    } finally { setExporting(false); }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  const opcionesEmpresa = empresas.map(empresa => (
    <SelectItem key={empresa.id} value={empresa.id}>{empresa.razon_social}</SelectItem>
  ));
  const selectorCliente = isCliente && empresas.length > 1 ? (
    <Select value={empresaFiltrada ?? undefined} onValueChange={setEmpresaCliente}>
      <SelectTrigger
        aria-label="Empresa del calendario"
        className="h-auto min-h-11 gap-2 rounded-lg border-sidebar-border/40 bg-sidebar-accent/60 text-left text-sidebar-foreground hover:bg-sidebar-accent sm:h-auto [&>svg]:shrink-0"
      >
        <div className="min-w-0">
          <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-sidebar-foreground/60">Mi Empresa</span>
          <span className="block break-words font-semibold leading-snug">
            <SelectValue placeholder="Selecciona una empresa" />
          </span>
        </div>
      </SelectTrigger>
      <SelectContent align="start" className="max-w-[min(24rem,calc(100vw-2rem))]">
        {opcionesEmpresa}
      </SelectContent>
    </Select>
  ) : undefined;

  return (
    <DashboardLayout currentPage="/calendario" clientCompanyControl={selectorCliente}>
      <div className="space-y-6">
        <PageHeader
          eyebrow="Agenda · Vencimientos"
          title="Calendario de Cumplimiento"
          description="Revisa tus vencimientos y registra entregas sin salir del calendario."
          actions={
            <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void exportCalendar()} disabled={exporting || !itemsFiltrados?.length} title="Descargar obligaciones pendientes de la vista actual con sus recordatorios">
              <Download className="w-3.5 h-3.5 mr-1.5" />{exporting ? 'Exportando…' : 'Descargar .ics'}
            </Button>
            {!isCliente && (
              <div className="flex items-center gap-2 bg-card border border-border-subtle rounded-xl px-3 py-1.5 shadow-elegant">
                <Building2 className="w-3.5 h-3.5 text-primary" />
                <Select
                  value={empresaFiltrada ?? undefined}
                  onValueChange={setSelectedEmpresaId}
                >
                  <SelectTrigger aria-label="Empresa del calendario" className="w-[240px] border-0 shadow-none p-0 h-auto font-mono text-xs uppercase tracking-wider focus:ring-0">
                    <SelectValue placeholder="Todas las empresas" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas las empresas</SelectItem>
                    {opcionesEmpresa}
                  </SelectContent>
                </Select>
              </div>
            )}
            </div>
          }
        />

        {empresasError && <p role="alert" className="text-sm text-muted-foreground">No pudimos cargar el filtro de empresas.</p>}
        {(!isCliente || empresaFiltrada) && <DashboardCalendar
          key={isCliente ? empresaFiltrada : 'equipo'}
          height="700px"
          refreshKey={refreshKey}
          onExportItemsChange={setExportItems}
          filterEmpresaId={empresaFiltrada}
          onEventClick={(event) => {
            const { type, data } = event.resource;
            if (type === 'tarea') setTaskId(event.resource.rawId ?? data?.id ?? null);
          }}
        />}
        <Suspense fallback={<p role="status">Cargando detalle…</p>}>
          {taskId && <TareaDetailSheet tareaId={taskId} open onOpenChange={open => { if (!open) setTaskId(null); }} onUpdate={() => setRefreshKey(value => value + 1)} />}
        </Suspense>
      </div>
    </DashboardLayout>
  );
}
