-- Reglas de calendario para 4 obligaciones fiscales mensuales del catálogo que hoy
-- aparecen en "Por revisar" (parametros = {} → el motor no genera periodos).
--
-- NO APLICAR sin firma: la restricción obligacion_reglas_validacion exige un usuario
-- real en validada_por. Reemplaza el correo de abajo por el de la persona que
-- valida el contenido normativo (administrador / responsable fiscal).
--
-- Criterio: fecha NOMINAL más temprana que señala la norma, sin recorrer por días
-- inhábiles (dias_habiles=false). Un día inhábil solo puede recorrer el plazo legal
-- hacia después (CFF art. 12), así que la fecha mostrada nunca es tardía; a cambio,
-- en fines de semana/feriados el cliente verá el aviso antes del plazo real.
--
-- Fuera de alcance (siguen en "Por revisar", requieren datos por empresa o calendario):
--   * Pago anual de derechos art. 40 m) LFD: depende de modalidad, ejercicio y resolución.
--   * Informes de descargo Anexo 30: calendario validado solo hasta 30/11/2026; falta
--     calendario de días inhábiles dic-2026/2027.
--
-- Clave de periodo: el motor usa el mes del vencimiento (la declaración de noviembre,
-- que vence el 17/12, queda como periodo 2026-12). Es la convención existente; las
-- ocurrencias ya capturadas con la misma clave no se duplican (ON CONFLICT DO NOTHING).
-- Solo se generan vencimientos desde hoy en adelante: no crea "vencidas" retroactivas.
BEGIN;

SET LOCAL app.validador_email = 'REEMPLAZAR_CON_CORREO_DEL_VALIDADOR';

DO $$
DECLARE
  v_validador uuid;
  v_email text := current_setting('app.validador_email', true);
BEGIN
  SELECT id INTO v_validador FROM auth.users WHERE lower(email) = lower(v_email);
  IF v_validador IS NULL THEN
    RAISE EXCEPTION 'Configura app.validador_email con el correo de un usuario existente (actual: %)', v_email;
  END IF;

  INSERT INTO public.obligacion_reglas
    (catalogo_id, version, tipo_control, origen_control, clasificacion_estado, normativa_estado,
     aplicabilidad, parametros, fuente_url, fuente_referencia, validada_por, validada_en, created_by, importacion_referencia)
  VALUES
  -- Declaración fiscal mensual de IVA
  ('92cbb8be-aabf-4145-9b7d-f1703bc31c71', 3, 'periodica', 'normativo', 'aprobada', 'validada', '{}',
   '{"frecuencia":"mensual","dia":17,"dias_habiles":false}',
   'https://www.diputados.gob.mx/LeyesBiblio/pdf/LIVA.pdf',
   'LIVA art. 5o.-D: pago mensual a más tardar el día 17 del mes siguiente. Fecha nominal sin recorrido por inhábiles (CFF 12 solo lo pospone).',
   v_validador, now(), v_validador, 'reglas_fiscales_mensuales_20261203'),
  -- Entero de ISR retenido a trabajadores
  ('3f6d2c99-c9f5-4d14-95e2-0f8dc57440d2', 3, 'periodica', 'normativo', 'aprobada', 'validada', '{}',
   '{"frecuencia":"mensual","dia":17,"dias_habiles":false}',
   'https://www.diputados.gob.mx/LeyesBiblio/pdf/LISR.pdf',
   'LISR art. 96: retenciones mensuales enteradas a más tardar el día 17 del mes siguiente (CFF art. 6 fr. I supletorio). Fecha nominal sin recorrido por inhábiles.',
   v_validador, now(), v_validador, 'reglas_fiscales_mensuales_20261203'),
  -- DIOT
  ('775a46cc-0dca-4f94-9cc8-5e04402d34b1', 3, 'periodica', 'normativo', 'aprobada', 'validada', '{}',
   '{"frecuencia":"mensual","dia":17,"dias_habiles":false}',
   'https://www.diputados.gob.mx/LeyesBiblio/pdf/LIVA.pdf',
   'LIVA art. 32 fr. VIII: día 17 del mes siguiente. RMF 2026 regla 4.5.1 permite presentar durante el mes inmediato posterior en ciertos supuestos; se usa el día 17 como fecha más temprana (conservadora) para todos.',
   v_validador, now(), v_validador, 'reglas_fiscales_mensuales_20261203'),
  -- Contabilidad electrónica (balanza mensual)
  ('8b3502e4-25a8-46e0-a978-ff55b2b67f10', 3, 'periodica', 'normativo', 'aprobada', 'validada', '{}',
   '{"frecuencia":"mensual","dia":3,"dias_habiles":false}',
   'https://www.sat.gob.mx/minisitio/NormatividadRMFyRGCE/documentos2026/rmf/rmf/RMF_2026-DOF-28122025.pdf',
   'RMF 2026 regla 2.8.1.6: balanza mensual de personas morales a más tardar el día 3 del segundo mes posterior (físicas: día 5). Se usa el día 3 como fecha más temprana. Catálogo de cuentas inicial/modificado no se calendariza aquí.',
   v_validador, now(), v_validador, 'reglas_fiscales_mensuales_20261203');
END $$;

-- Genera los periodos de los próximos 12 meses para todas las empresas con estas obligaciones.
SELECT public.asegurar_horizonte_calendario(NULL);

COMMIT;
