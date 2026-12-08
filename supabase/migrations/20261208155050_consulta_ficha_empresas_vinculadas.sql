BEGIN;

-- La ficha y las tareas siguen el vínculo unidireccional que ya usa el calendario.
CREATE POLICY apoderados_select_vinculados
  ON public.apoderados_legales FOR SELECT TO authenticated
  USING (calendario_privado.tiene_acceso_vinculado(empresa_id));

CREATE POLICY domicilios_select_vinculados
  ON public.domicilios_operacion FOR SELECT TO authenticated
  USING (calendario_privado.tiene_acceso_vinculado(empresa_id));

CREATE POLICY agentes_aduanales_select_vinculados
  ON public.agentes_aduanales FOR SELECT TO authenticated
  USING (calendario_privado.tiene_acceso_vinculado(empresa_id));

CREATE POLICY tareas_select_vinculadas
  ON public.tareas FOR SELECT TO authenticated
  USING (calendario_privado.tiene_acceso_vinculado(empresa_id));

CREATE POLICY responsables_propios_select_vinculados
  ON public.obligacion_responsables FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.obligaciones o
      WHERE o.id = obligacion_responsables.obligacion_id
        AND calendario_privado.tiene_acceso_vinculado(o.empresa_id)
    )
  );

CREATE POLICY adjuntos_tareas_select_vinculados
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'task-attachments'
    AND EXISTS (
      SELECT 1 FROM public.tareas t
      WHERE t.id::text = split_part(objects.name, '/', 1)
        AND calendario_privado.tiene_acceso_vinculado(t.empresa_id)
    )
  );

COMMIT;
