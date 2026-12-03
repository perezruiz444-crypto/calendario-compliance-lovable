/** Semáforo de cumplimiento compartido por Pendientes y Calendario (mismo criterio que el tutorial). */
export const DIAS_POR_VENCER = 7;

export type SemaforoEstado = 'vencida' | 'por_vencer' | 'al_corriente' | 'cumplida';

/** daysUntil: días de calendario hasta el vencimiento (negativo = ya pasó). */
export function semaforoEstado(daysUntil: number | null, cumplida: boolean): SemaforoEstado | null {
  if (cumplida) return 'cumplida';
  if (daysUntil === null || !Number.isFinite(daysUntil)) return null;
  if (daysUntil < 0) return 'vencida';
  return daysUntil <= DIAS_POR_VENCER ? 'por_vencer' : 'al_corriente';
}

export const SEMAFORO_TEXT_CLASS: Record<SemaforoEstado, string> = {
  vencida: 'text-destructive',
  por_vencer: 'text-warning',
  al_corriente: 'text-success',
  cumplida: 'text-success',
};
