import { pendingNext30, calendarEventIsDone } from '@/lib/dashboardCalendar';
import { parseCalendarDate, mexicoDateKey, addCalendarDays, calendarDaysUntil } from '@/lib/obligationDate';
import type { CalendarExportItem } from '@/lib/calendarIcs';
import { includeObligationAction,selectObligationType,latestScheduledReviews } from '../../../supabase/functions/_shared/obligationPresentation';
import { obligationOverviewClient } from '@/hooks/useObligationOverview';
import { loadAllPages } from '@/lib/pagination';
import { obligationsV2Enabled } from '@/lib/obligationFeature';
import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import { EventClickArg, DatesSetArg, EventContentArg } from '@fullcalendar/core';
import esLocale from '@fullcalendar/core/locales/es';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Calendar, AlertCircle, Building2, ClipboardList, Scale, CalendarDays, Repeat } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { es as esLocaleDate } from 'date-fns/locale';
import ObligacionDetailSheet from '@/components/obligaciones/ObligacionDetailSheet';
import { ObligacionesPorUrgencia } from '@/components/obligaciones/ObligacionesPorUrgencia';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronDown } from 'lucide-react';
import { ocurrenciasCumplidas } from '@/lib/obligaciones';
import { DIAS_POR_VENCER, semaforoEstado, type SemaforoEstado } from '@/lib/semaforo';

interface FcEvent {
  id: string;
  title: string;
  start: string;
  end?: string;
  allDay: true;
  backgroundColor: string;
  borderColor: string;
  textColor: string;
  extendedProps: {
    type: 'tarea' | 'obligacion';
    prioridad?: string;
    estado?: string;
    completada?: boolean;
    rawId?: string;
    ocurrenciaId?: string;
    revisionId?: string;
    categoria?: string;
    origenFecha?: string;
    empresaId?: string;
    isRecurrente?: boolean;
    /** Fila de origen (tarea); los consumidores solo leen `id` y `empresa_id`. */
    data?: { id: string; empresa_id: string };
  };
}

/** Lo que recibe `onEventClick`. */
export interface CalendarEventClick {
  id: string;
  title: string;
  start: Date | null;
  end: Date | null;
  resource: FcEvent['extendedProps'];
}

type EventType = 'tarea' | 'obligacion';
const TYPE_LABELS: Record<EventType, string> = {
  obligacion: 'Obligaciones',
  tarea: 'Tareas',
};
const TYPE_HELP: Record<EventType, string> = {
  obligacion: 'Trámites legales recurrentes (SAT, INEGI, IMMEX)',
  tarea: 'Pendientes operativos del despacho',
};
const TYPE_COLORS: Record<EventType, string> = {
  obligacion: 'hsl(var(--primary))',
  tarea: 'hsl(25 95% 53%)',
};

interface DashboardCalendarProps {
  onEventClick?: (event: CalendarEventClick) => void;
  height?: string;
  filterEmpresaId?: string | null;
  onExportItemsChange?: (items: CalendarExportItem[] | null) => void;
  refreshKey?: number;
}

const SEMAFORO_EVENT_COLORS: Record<SemaforoEstado, { bg: string; border: string }> = {
  cumplida: { bg: 'hsl(var(--success) / 0.25)', border: 'hsl(var(--success))' },
  vencida: { bg: 'hsl(var(--destructive) / 0.15)', border: 'hsl(var(--destructive))' },
  por_vencer: { bg: 'hsl(var(--warning) / 0.18)', border: 'hsl(var(--warning))' },
  al_corriente: { bg: 'hsl(var(--success) / 0.08)', border: 'hsl(var(--success))' },
};

/** Semáforo de obligaciones: rojo vencida · amarillo vence en ≤7 días · verde al corriente o cumplida. */
function semaforoColor(daysUntil: number, isDone: boolean): { bg: string; border: string } {
  return SEMAFORO_EVENT_COLORS[semaforoEstado(daysUntil, isDone) ?? 'al_corriente'];
}

function eventColor(type: string, prioridad?: string, isOverdue?: boolean, isDone?: boolean): { bg: string; border: string } {
  if (isDone) return { bg: 'hsl(var(--success) / 0.15)', border: 'hsl(var(--success))' };
  if (isOverdue) return { bg: 'hsl(var(--destructive) / 0.15)', border: 'hsl(var(--destructive))' };
  if (type === 'tarea') {
    if (prioridad === 'alta')  return { bg: 'hsl(var(--urgent) / 0.15)', border: 'hsl(var(--urgent))' };
    if (prioridad === 'media') return { bg: 'hsl(var(--warning) / 0.15)', border: 'hsl(var(--warning))' };
    if (prioridad === 'baja')  return { bg: 'hsl(var(--success) / 0.15)', border: 'hsl(var(--success))' };
    return { bg: 'hsl(var(--primary) / 0.12)', border: 'hsl(var(--primary))' };
  }
  return { bg: 'hsl(var(--muted))', border: 'hsl(var(--border))' };
}

const SEMAFORO_LEYENDA = [
  { label: 'Vencida', color: 'hsl(var(--destructive))' },
  { label: `Vence en ${DIAS_POR_VENCER} días o menos`, color: 'hsl(var(--warning))' },
  { label: 'Al corriente / cumplida', color: 'hsl(var(--success))' },
];

const EVENT_ICONS: Record<string, React.ReactNode> = {
  tarea: <ClipboardList className="h-3 w-3 flex-shrink-0 inline-block" />,
  obligacion: <Scale className="h-3 w-3 flex-shrink-0 inline-block" />,
};

function EventContent({ eventInfo }: { eventInfo: EventContentArg }) {
  const { extendedProps, title } = eventInfo.event;
  const type: string = extendedProps.type;
  const isRec = extendedProps.isRecurrente;
  const icon = EVENT_ICONS[type] ?? <CalendarDays className="h-3 w-3 flex-shrink-0 inline-block" />;
  return (
    <div className="flex items-center gap-1 px-1.5 py-0.5 w-full overflow-hidden text-[11px] font-medium leading-tight">
      <span className="flex items-center gap-1 truncate">
        {icon}
        <span className="truncate">{title}</span>
        {isRec && <Repeat className="h-2.5 w-2.5 flex-shrink-0 opacity-60" aria-label="Recurrente" />}
      </span>
    </div>
  );
}

export default function DashboardCalendar({ onEventClick, height = '580px', filterEmpresaId, onExportItemsChange, refreshKey = 0 }: DashboardCalendarProps) {
  const { user, role } = useAuth();
  const calRef = useRef<FullCalendar>(null);
  const [events, setEvents] = useState<FcEvent[]>([]);
  const [hideCompleted, setHideCompleted] = useState(false);
  const [horizonError, setHorizonError] = useState(false);
  const requestId = useRef(0);
  const invalidateRequests = useCallback(() => { requestId.current++; }, []);
  const [loading, setLoading] = useState(false);
  const [dateRange, setDateRange] = useState<{ start: Date; end: Date } | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showNext30, setShowNext30] = useState(false);
  const [selectedObId, setSelectedObId] = useState<string | null>(null);
  const [selectedOcurrenciaId, setSelectedOcurrenciaId] = useState<string | null>(null);
  const [selectedRevisionId, setSelectedRevisionId] = useState<string | null>(null);
  const [empresas, setEmpresas] = useState<{ id: string; razon_social: string }[]>([]);
  // Por defecto, los clientes no ven Tareas (son operativas internas del despacho)
  const [activeTypes, setActiveTypes] = useState<Set<EventType>>(
    role === 'cliente'
      ? new Set<EventType>(['obligacion'])
      : new Set<EventType>(['obligacion', 'tarea'])
  );

  const toggleType = (t: EventType) => {
    setActiveTypes(prev => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t); else next.add(t);
      return next;
    });
  };

  useEffect(() => {
    supabase
      .from('empresas')
      .select('id, razon_social')
      .order('razon_social')
      .then(({ data }) => setEmpresas(data || []));
  }, []);

  const [fetchError,setFetchError]=useState(false);
  const fetchEvents = useCallback(async (start: Date, end: Date) => {
    if (!user) return;
    const currentRequest = ++requestId.current;
    setLoading(true);setFetchError(false);setHorizonError(false);
    try {
    if (obligationsV2Enabled) {
      const { error } = await obligationOverviewClient.rpc('asegurar_horizonte_calendario',
        filterEmpresaId && filterEmpresaId !== 'all' ? { p_empresa_id: filterEmpresaId } : {});
      if (currentRequest !== requestId.current) return;
      setHorizonError(!!error);
    }
    // Cargar la unión de la vista abierta y los próximos 30 días.
    const hoy = mexicoDateKey();
    const limite = addCalendarDays(hoy, 30);
    const viewStart = format(start, 'yyyy-MM-dd');
    const viewEnd = format(end, 'yyyy-MM-dd');
    const rangeFilter = `and(fecha_vencimiento.gte.${viewStart},fecha_vencimiento.lt.${viewEnd}),and(fecha_vencimiento.gte.${hoy},fecha_vencimiento.lte.${limite})`;
    const allEvents: FcEvent[] = [];

    // Fase 2: el timeline se alimenta de OCURRENCIAS reales (fecha_vencimiento vive
    // aquí, no en la obligación-semilla). El estado "cumplida" viene del cumplimiento
    // vigente de la ocurrencia.
    let obsQuery = obligationOverviewClient
      .from('obligacion_ocurrencias')
      .select('id, obligacion_id, empresa_id, periodo_key, fecha_vencimiento, estado, origen_fecha, evento_id, obligaciones!inner(id, nombre, categoria, catalogo_id, activa), empresas(razon_social)')
      .eq('obligaciones.activa',true)
      .or(rangeFilter);
    if (filterEmpresaId && filterEmpresaId !== 'all') {
      obsQuery = obsQuery.eq('empresa_id', filterEmpresaId);
    }
    const obs = await loadAllPages((offset, size) => obsQuery.order('id').range(offset, offset + size - 1));
    const rules=obligationsV2Enabled?await loadAllPages((offset,size)=>obligationOverviewClient.from('obligacion_reglas').select('*').order('id').range(offset,offset+size-1)):[];

    // Cumplimientos vigentes de esas ocurrencias -> set de ocurrencias cumplidas.
    const ocIds = (obs || []).map((o) => o.id);
    const cumplidasSet = new Set<string>();
    if (ocIds.length > 0) {
      for (let offset = 0; offset < ocIds.length; offset += 200) {
        const ids = ocIds.slice(offset, offset + 200);
        const cData = await loadAllPages((from, size) => supabase.from('obligacion_cumplimientos')
          .select('id, ocurrencia_id, completada, vigente').in('ocurrencia_id', ids).order('id').range(from, from + size - 1));
        for (const id of ocurrenciasCumplidas(cData)) cumplidasSet.add(id);
      }
    }

    (obs || []).forEach((ob) => {
      if (!ob.fecha_vencimiento) return;
      const tipo=selectObligationType(rules,{id:ob.obligacion_id,catalogo_id:ob.obligaciones?.catalogo_id??null});
      if(obligationsV2Enabled&&!includeObligationAction(tipo,ob.origen_fecha,ob.evento_id))return;
      const isDone = cumplidasSet.has(ob.id) || (!obligationsV2Enabled&&ob.estado==='cumplida');
      const nombre = ob.obligaciones?.nombre ?? 'Obligación';
      const { bg, border } = semaforoColor(calendarDaysUntil(ob.fecha_vencimiento), isDone);
      allEvents.push({
        id: `oc-${ob.id}`,
        title: `${isDone ? '✓ ' : ''}${nombre}${ob.empresas?.razon_social ? ` · ${ob.empresas.razon_social}` : ''}`,
        start: ob.fecha_vencimiento,
        allDay: true,
        backgroundColor: bg,
        borderColor: border,
        textColor: 'hsl(var(--foreground))',
        // rawId = obligación padre (para abrir el detail sheet); ocurrenciaId aparte.
        extendedProps: { type: 'obligacion', rawId: ob.obligacion_id, ocurrenciaId: ob.id, empresaId: ob.empresa_id, categoria: ob.obligaciones?.categoria, origenFecha: ob.origen_fecha, isRecurrente: !!ob.obligaciones?.catalogo_id, estado: ob.estado, completada: isDone, data: ob },
      });
    });

    if(obligationsV2Enabled){
      const reviews=await loadAllPages((offset,size)=>{
        let query=obligationOverviewClient.from('obligacion_revisiones').select('*').order('id').range(offset,offset+size-1);
        if(filterEmpresaId&&filterEmpresaId!=='all')query=query.eq('empresa_id',filterEmpresaId);
        return query;
      });
      const parents=await loadAllPages((offset,size)=>{
        let query=supabase.from('obligaciones').select('id,nombre,catalogo_id,empresa_id,categoria').eq('activa',true).order('id').range(offset,offset+size-1);
        if(filterEmpresaId&&filterEmpresaId!=='all')query=query.eq('empresa_id',filterEmpresaId);
        return query;
      });
      for(const review of latestScheduledReviews(reviews)){
        const ob=parents.find(o=>o.id===review.obligacion_id);
        if(!ob||selectObligationType(rules,ob)!=='condicion'||!review.proxima_revision||!((review.proxima_revision>=viewStart&&review.proxima_revision<viewEnd)||(review.proxima_revision>=hoy&&review.proxima_revision<=limite)))continue;
        const colors=semaforoColor(calendarDaysUntil(review.proxima_revision),false);
        allEvents.push({id:`revision-${review.id}`,title:`Revisión interna: ${ob.nombre}`,start:review.proxima_revision,allDay:true,backgroundColor:colors.bg,borderColor:colors.border,textColor:'hsl(var(--foreground))',extendedProps:{type:'obligacion',rawId:ob.id,empresaId:ob.empresa_id,revisionId:review.id,categoria:ob.categoria,origenFecha:'interna'}});
      }
    }
    let tareasQuery = supabase
      .from('tareas')
      .select('id, titulo, prioridad, estado, fecha_vencimiento, empresa_id, empresas(razon_social)')
      .not('estado', 'in', '(completada,cancelada)')
      .or(rangeFilter);
    if (filterEmpresaId && filterEmpresaId !== 'all') {
      tareasQuery = tareasQuery.eq('empresa_id', filterEmpresaId);
    }
    const tareas = await loadAllPages((offset, size) => tareasQuery.order('id').range(offset, offset + size - 1));

    (tareas || []).forEach(t => {
      if (!t.fecha_vencimiento) return;
      const overdue = calendarDaysUntil(t.fecha_vencimiento) < 0;
      const { bg, border } = eventColor('tarea', t.prioridad ?? undefined, overdue);
      allEvents.push({
        id: `tarea-${t.id}`,
        title: t.titulo,
        start: t.fecha_vencimiento,
        allDay: true,
        backgroundColor: bg,
        borderColor: border,
        textColor: 'hsl(var(--foreground))',
        extendedProps: { type: 'tarea', rawId: t.id, prioridad: t.prioridad ?? undefined, estado: t.estado ?? undefined, data: t },
      });
    });

    if (currentRequest === requestId.current) setEvents(allEvents);
    } catch {if (currentRequest === requestId.current) {setEvents([]);setFetchError(true);}}
    finally {if (currentRequest === requestId.current) setLoading(false);}
  }, [user, filterEmpresaId]);

  // Eventos visibles según chips de tipo
  const visibleEvents = useMemo(() => events.filter(e => activeTypes.has(e.extendedProps.type as EventType) && !(role === 'cliente' && e.extendedProps.type === 'tarea') && (!hideCompleted || !calendarEventIsDone(e))), [events, activeTypes, hideCompleted, role]);

  const exportItems = useMemo<CalendarExportItem[]>(() => visibleEvents.filter(e => e.extendedProps.type === 'obligacion' && !calendarEventIsDone(e) && e.extendedProps.estado !== 'cancelada' && dateRange && e.start >= format(dateRange.start, 'yyyy-MM-dd') && e.start < format(dateRange.end, 'yyyy-MM-dd'))
    .map(e => ({ id: e.id, title: e.title, date: e.start, empresaId: e.extendedProps.empresaId!, categoria: e.extendedProps.categoria ?? 'general', description: e.extendedProps.origenFecha === 'interna' ? 'Objetivo interno pendiente.' : e.extendedProps.origenFecha === 'normativa' ? 'Fecha normativa registrada.' : 'Fecha registrada; regla por validar.' })), [visibleEvents, dateRange]);

  useEffect(() => { onExportItemsChange?.(loading || fetchError || !dateRange ? null : exportItems); }, [onExportItemsChange, exportItems, loading, fetchError, dateRange]);

  // Independiente de la vista de FullCalendar, excluye lo ya cumplido.
  const next30 = pendingNext30(visibleEvents, mexicoDateKey());

  const handleDatesSet = useCallback((arg: DatesSetArg) => {
    setDateRange(previous => previous?.start.getTime() === arg.start.getTime() && previous.end.getTime() === arg.end.getTime() ? previous : { start: arg.start, end: arg.end });
  }, []);

  useEffect(() => {
    if (dateRange) void fetchEvents(dateRange.start, dateRange.end);
    return invalidateRequests;
  }, [dateRange, fetchEvents, invalidateRequests, refreshKey]);

  const handleEventClick = useCallback((arg: EventClickArg) => {
    const extendedProps = arg.event.extendedProps as FcEvent['extendedProps'];
    if (extendedProps.type === 'obligacion' && extendedProps.rawId) {
      setSelectedObId(extendedProps.rawId);
      setSelectedOcurrenciaId(extendedProps.ocurrenciaId ?? null);
      setSelectedRevisionId(extendedProps.revisionId ?? null);
      setSheetOpen(true);
      return;
    }
    if (onEventClick) {
      onEventClick({ id: arg.event.id, title: arg.event.title, start: arg.event.start, end: arg.event.end, resource: extendedProps });
    } else {
      toast.info(arg.event.title, { description: `${extendedProps.type} · ${arg.event.start?.toLocaleDateString('es-MX')}` });
    }
  }, [onEventClick]);

  if (!user) return null;

  return (
    <>
      {horizonError && <p role="alert" className="text-sm text-muted-foreground p-3">Mostramos las fechas existentes. No pudimos actualizar los próximos 12 meses; recarga para reintentar.</p>}
      {fetchError&&<p role="alert" className="text-sm text-destructive p-3">No pudimos cargar la agenda. Recarga para reintentar; no es una agenda vacía.</p>}
      <Card className="shadow-card">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="font-heading flex items-center gap-2">
                <Calendar className="w-5 h-5" />
                Calendario de Vencimientos
              </CardTitle>
              <CardDescription className="font-body">
                Obligaciones y tareas · click para ver detalle
              </CardDescription>
            </div>
            {loading && <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary" />}
          </div>
         

          {/* Chips de filtro por tipo */}
          <div className="flex flex-wrap gap-2 mt-3">
            {(Object.keys(TYPE_LABELS) as EventType[])
              .filter(t => !(role === 'cliente' && t === 'tarea'))
              .map(t => {
                const active = activeTypes.has(t);
                const count = events.filter(e => e.extendedProps.type === t).length;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggleType(t)}
                    title={TYPE_HELP[t]}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-none text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-background border-border shadow-sm'
                        : 'bg-muted/40 border-transparent text-muted-foreground opacity-60 hover:opacity-100'
                    }`}
                    aria-pressed={active}
                    aria-label={`${TYPE_LABELS[t]}: ${TYPE_HELP[t]}`}
                  >
                    <span className="w-2 h-2 rounded-full" style={{ background: TYPE_COLORS[t] }} />
                    {TYPE_LABELS[t]}
                    <span className="text-muted-foreground/70">({count})</span>
                  </button>
                );
              })}
            {activeTypes.has('obligacion') && (
              <div className="flex flex-wrap items-center gap-3 px-1 text-xs text-muted-foreground" aria-label="Semáforo de obligaciones">
                {SEMAFORO_LEYENDA.map(item => (
                  <span key={item.label} className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: item.color }} />
                    {item.label}
                  </span>
                ))}
              </div>
            )}
            <button type="button" aria-pressed={hideCompleted} onClick={() => setHideCompleted(value => !value)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-none text-xs font-medium border transition-colors ${hideCompleted ? 'bg-primary/10 border-primary/40 text-primary' : 'bg-background border-border text-muted-foreground'}`}>
              Ocultar cumplidas
            </button>
          </div>
        </CardHeader>
        <CardContent>
          <div style={{ height }}>
            <FullCalendar
              ref={calRef}
              plugins={[dayGridPlugin, listPlugin, interactionPlugin]}
              locale={esLocale}
              initialView="dayGridMonth"
              headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,listMonth,listYear' }}
              buttonText={{ today: 'Hoy', month: 'Mes', listMonth: 'Agenda', listYear: 'Próximos' }}
              views={{
                listYear: { type: 'list', duration: { days: 30 }, buttonText: 'Próximos 30 días' }
              }}
              events={visibleEvents}
              eventContent={(info) => <EventContent eventInfo={info} />}
              eventClick={handleEventClick}
              datesSet={handleDatesSet}
              height="100%"
              dayMaxEvents={3}
              moreLinkText={n => `+${n} más`}
              nowIndicator
              eventDisplay="block"
              noEventsContent="No hay vencimientos en este periodo"
            />
          </div>
        </CardContent>

        {next30.length > 0 && (
          <div className="px-6 pb-5">
            <Collapsible open={showNext30} onOpenChange={setShowNext30}>
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg border border-border-subtle bg-muted/30 hover:bg-muted/50 transition-colors text-sm font-semibold"
                >
                  <CalendarDays className="w-4 h-4 text-primary" />
                  <span className="font-heading">Próximos 30 días</span>
                  <span className="text-muted-foreground font-normal">({next30.length})</span>
                  <ChevronDown className={`w-4 h-4 ml-auto text-muted-foreground transition-transform ${showNext30 ? 'rotate-180' : ''}`} />
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent className="pt-3">
                <ObligacionesPorUrgencia
                  items={next30}
                  getFecha={(e) => e.start}
                  getKey={(e) => e.id}
                  renderItem={(e) => (
                    <button
                      type="button"
                      onClick={() => handleEventClick({ event: { extendedProps: e.extendedProps, id: e.id, title: e.title } } as unknown as EventClickArg)}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg border border-border-subtle bg-card hover:shadow-elegant transition-all text-left"
                    >
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: TYPE_COLORS[e.extendedProps.type] }} />
                      <span className="flex-1 min-w-0 truncate text-sm font-medium">{e.title}</span>
                      <span className="text-xs text-muted-foreground shrink-0 font-mono">
                        {format(parseCalendarDate(e.start), 'dd MMM', { locale: esLocaleDate })}
                      </span>
                    </button>
                  )}
                />
              </CollapsibleContent>
            </Collapsible>
          </div>
        )}
      </Card>

      <ObligacionDetailSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        obligacionId={selectedObId}
        ocurrenciaId={selectedOcurrenciaId}
        revisionId={selectedRevisionId}
        onCumplimientoChange={() => { if (dateRange) fetchEvents(dateRange.start, dateRange.end); }}
      />

      <style>{`
        .fc { font-family: inherit; }
        .fc .fc-toolbar-title { font-family: 'IBM Plex Sans Condensed', sans-serif; font-size: 1.2rem; font-weight: 700; text-transform: uppercase; }
        .fc .fc-button {
          background: hsl(var(--background)) !important;
          border: 1px solid hsl(var(--border)) !important;
          color: hsl(var(--muted-foreground)) !important;
          border-radius: 0 !important;
          padding: 5px 14px !important;
          font-family: 'IBM Plex Sans Condensed', sans-serif !important;
          font-size: 0.8rem !important;
          font-weight: 600 !important;
          text-transform: uppercase !important;
          letter-spacing: 0.04em !important;
          box-shadow: none !important;
          transition: all 0.15s !important;
        }
        .fc .fc-button:hover { background: hsl(var(--muted)) !important; color: hsl(var(--foreground)) !important; }
        .fc .fc-button-active, .fc .fc-button-primary:not(:disabled).fc-button-active {
          background: hsl(var(--primary)) !important;
          color: hsl(var(--primary-foreground)) !important;
          border-color: hsl(var(--primary)) !important;
        }
        .fc .fc-button-group { gap: 3px; }
        .fc .fc-col-header-cell { background: transparent; }
        .fc .fc-col-header-cell-cushion {
          font-family: 'IBM Plex Mono', monospace; font-size: 0.68rem; font-weight: 500;
          text-transform: uppercase; letter-spacing: 0.08em;
          color: hsl(var(--muted-foreground)); padding: 8px 4px;
        }
        .fc .fc-daygrid-day { background: hsl(var(--card)); }
        .fc .fc-daygrid-day:hover { background: hsl(var(--muted) / 0.4); }
        .fc .fc-daygrid-day.fc-day-today { background: hsl(var(--sello) / 0.06); }
        .fc .fc-daygrid-day-number { font-size: 0.78rem; color: hsl(var(--foreground)); font-weight: 500; padding: 4px 6px; }
        .fc .fc-day-today .fc-daygrid-day-number { background: hsl(var(--sello)); color: hsl(var(--sello-foreground)); font-weight: 700; }
        .fc td, .fc th { border-color: hsl(var(--border) / 0.5) !important; }
        .fc .fc-scrollgrid { border-color: hsl(var(--border) / 0.5) !important; border-radius: var(--radius); overflow: hidden; }
        .fc-event { border-radius: 0 !important; border-left-width: 3px !important; cursor: pointer !important; }
        .fc-event:hover { opacity: 0.85; transition: opacity 0.1s; }
        .fc .fc-list-event:hover td { background: hsl(var(--muted) / 0.4) !important; cursor: pointer; }
        .fc .fc-list-day-cushion { background: hsl(var(--muted) / 0.6) !important; }
        .fc .fc-list-event-dot { border-radius: 50% !important; }
        .fc .fc-more-link { font-size: 0.72rem; color: hsl(var(--primary)); font-weight: 600; }
        .fc .fc-popover { background: hsl(var(--card)); border: 1px solid hsl(var(--border)); border-radius: var(--radius); box-shadow: 0 8px 24px hsl(var(--foreground) / 0.12); }
        .fc .fc-popover-header { background: hsl(var(--muted) / 0.5); border-radius: var(--radius) var(--radius) 0 0; }
        @media (max-width: 640px) {
          .fc .fc-header-toolbar { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
          .fc .fc-toolbar-chunk { display: flex; justify-content: center; }
          .fc .fc-toolbar-chunk:nth-child(2) { grid-row: 1; }
          .fc .fc-toolbar-title { font-size: 1rem; }
          .fc .fc-button { padding: 5px 10px !important; font-size: 0.72rem !important; }
        }
      `}</style>
    </>
  );
}
