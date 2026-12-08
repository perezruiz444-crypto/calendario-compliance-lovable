BEGIN;

-- La ruta puede empezar por la tarea heredada o por la empresa, incluidos borradores guardados.
-- En ambos casos, la tarea tiene que referenciar el objeto exacto.
ALTER POLICY adjuntos_tareas_select_vinculados ON storage.objects
  USING (
    bucket_id = 'task-attachments'
    AND EXISTS (
      SELECT 1 FROM public.tareas t
      WHERE split_part(objects.name, '/', 1) IN (t.empresa_id::text, t.id::text)
        AND calendario_privado.tiene_acceso_vinculado(t.empresa_id)
        AND t.archivos_adjuntos @> jsonb_build_array(jsonb_build_object('path', objects.name))
    )
  );

COMMIT;
