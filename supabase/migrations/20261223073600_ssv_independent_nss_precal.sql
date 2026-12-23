-- Independizar Subcuenta del flujo Mejoravit/Compro tu casa.
-- El helper es privado: solo las RPC autorizadas pueden consultarlo.
CREATE OR REPLACE FUNCTION public.ssv_nss_con_documentos(p_org uuid, p_nss text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.ssv_expedientes s
    JOIN public.ssv_documentos d ON d.expediente_id = s.id
    WHERE s.organization_id = p_org
      AND regexp_replace(coalesce(s.datos->>'nss', ''), '[^0-9]', '', 'g') = p_nss
  ) OR EXISTS (
    SELECT 1
    FROM public.expedientes e
    JOIN public.expediente_documentos d ON d.expediente_id = e.id
    WHERE e.organization_id = p_org AND e.nss = p_nss
      AND e.programa = 'subcuenta' AND e.ciclo_estado = 'activo'
      AND e.deleted_at IS NULL AND d.deleted_at IS NULL
  );
$$;
REVOKE ALL ON FUNCTION public.ssv_nss_con_documentos(uuid, text) FROM PUBLIC, anon, authenticated;


CREATE OR REPLACE FUNCTION public.asesor_lookup_nss_precal_gate(p_nss text, p_programa programa)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_actor UUID;
  v_role public.app_role;
  v_org UUID;
  v_nss TEXT;
  v_block_any INT;
  v_block_same INT;
  v_exp_id UUID;
  v_exp_asesor UUID;
  v_exp_programa public.programa;
  v_pendiente UUID;
BEGIN
  v_actor := public.current_profile_id();
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'asesor_lookup_nss_precal_gate: no autenticado'
      USING ERRCODE = '42501';
  END IF;

  SELECT p.app_role, p.organization_id INTO v_role, v_org
  FROM public.profiles p
  WHERE p.id = v_actor AND p.active = true;

  IF NOT FOUND OR v_role <> 'asesor' THEN
    RAISE EXCEPTION 'asesor_lookup_nss_precal_gate: solo asesor'
      USING ERRCODE = '42501';
  END IF;

  IF p_programa IS NULL THEN
    RAISE EXCEPTION 'asesor_lookup_nss_precal_gate: programa obligatorio'
      USING ERRCODE = '22023';
  END IF;

  v_nss := public.normalize_nss_mexico(p_nss);
  IF v_nss IS NULL OR v_nss !~ '^[0-9]{11}$' THEN
    RAISE EXCEPTION 'asesor_lookup_nss_precal_gate: NSS inválido'
      USING ERRCODE = '22023';
  END IF;

  IF p_programa = 'subcuenta' AND public.ssv_nss_con_documentos(v_org, v_nss) THEN
    RETURN jsonb_build_object(
      'status', 'blocked_ssv_documented',
      'message', 'Este NSS ya tiene documentación cargada en Subcuenta de vivienda. Continúa con el expediente existente; no se puede crear otra precalificación de Subcuenta.',
      'nss', v_nss, 'programa', p_programa
    );
  END IF;

  --------------------------------------------------------------------------
  -- A) EXPEDIENTES QUE BLOQUEAN: solo post-Mesa (P049 / P179)
  --------------------------------------------------------------------------
  SELECT count(*) INTO v_block_any
  FROM public.expedientes e
  WHERE e.organization_id = v_org
    AND e.nss = v_nss
    AND ((e.programa = 'subcuenta') = (p_programa = 'subcuenta'))
    AND e.deleted_at IS NULL
    AND e.ciclo_estado = 'activo'
    AND e.submitted_to_mesa = true;

  SELECT count(*) INTO v_block_same
  FROM public.expedientes e
  WHERE e.organization_id = v_org
    AND e.nss = v_nss
    AND e.programa = p_programa
    AND e.deleted_at IS NULL
    AND e.ciclo_estado = 'activo'
    AND e.submitted_to_mesa = true;

  -- Ambiguous solo sobre post-Mesa (varios pre-Mesa NO son ambiguous).
  IF v_block_any > 1 OR v_block_same > 1 THEN
    RETURN jsonb_build_object(
      'status', 'blocked_ambiguous',
      'message', 'Este NSS requiere revisión administrativa porque tiene más de un expediente vigente.',
      'nss', v_nss,
      'programa', p_programa
    );
  END IF;

  IF v_block_same = 1 THEN
    SELECT e.id, e.asesor_id, e.programa, e.reprecalificacion_pendiente_id
    INTO v_exp_id, v_exp_asesor, v_exp_programa, v_pendiente
    FROM public.expedientes e
    WHERE e.organization_id = v_org
      AND e.nss = v_nss
      AND e.programa = p_programa
      AND e.deleted_at IS NULL
      AND e.ciclo_estado = 'activo'
      AND e.submitted_to_mesa = true;

    IF v_exp_asesor IS DISTINCT FROM v_actor THEN
      RETURN jsonb_build_object(
        'status', 'blocked_other_asesor',
        'message', 'Este NSS ya tiene un expediente activo asignado a otro asesor.',
        'nss', v_nss,
        'programa', p_programa
      );
    END IF;

    RETURN jsonb_build_object(
      'status', 'reprecal_own_mesa',
      'message', 'Este NSS ya tiene un expediente activo asignado a ti. Puedes volver a precalificarlo; el resultado se actualizará en el mismo expediente.',
      'expediente_id', v_exp_id,
      'programa', v_exp_programa,
      'programa_actual', v_exp_programa,
      'programa_solicitado', p_programa,
      'cambio_programa', false,
      'nss', v_nss,
      'reprecalificacion_pendiente_id', v_pendiente
    );
  END IF;

  -- Un post-Mesa en otro programa
  IF v_block_any = 1 THEN
    SELECT e.id, e.asesor_id, e.programa, e.reprecalificacion_pendiente_id
    INTO v_exp_id, v_exp_asesor, v_exp_programa, v_pendiente
    FROM public.expedientes e
    WHERE e.organization_id = v_org
      AND e.nss = v_nss
      AND ((e.programa = 'subcuenta') = (p_programa = 'subcuenta'))
      AND e.deleted_at IS NULL
      AND e.ciclo_estado = 'activo'
      AND e.submitted_to_mesa = true;

    IF v_exp_asesor IS DISTINCT FROM v_actor THEN
      RETURN jsonb_build_object(
        'status', 'blocked_other_asesor',
        'message', 'Este NSS ya tiene un expediente activo asignado a otro asesor.',
        'nss', v_nss,
        'programa', p_programa
      );
    END IF;

    RETURN jsonb_build_object(
      'status', 'reprecal_change_programa',
      'message', 'Puedes solicitar cambio de programa sobre el mismo expediente. El programa y monto vigentes no cambian hasta que el Editor apruebe.',
      'expediente_id', v_exp_id,
      'programa', v_exp_programa,
      'programa_actual', v_exp_programa,
      'programa_solicitado', p_programa,
      'cambio_programa', true,
      'nss', v_nss,
      'reprecalificacion_pendiente_id', v_pendiente
    );
  END IF;

  --------------------------------------------------------------------------
  -- B) REUTILIZACIÓN PROPIA (pre-Mesa): evita duplicado del mismo asesor
  --    Otros asesores pre-Mesa NO bloquean → ok_create.
  --------------------------------------------------------------------------
  SELECT e.id, e.asesor_id, e.programa, e.reprecalificacion_pendiente_id
  INTO v_exp_id, v_exp_asesor, v_exp_programa, v_pendiente
  FROM public.expedientes e
  WHERE e.organization_id = v_org
    AND e.nss = v_nss
    AND e.programa = p_programa
    AND e.asesor_id = v_actor
    AND e.deleted_at IS NULL
    AND e.ciclo_estado = 'activo'
  ORDER BY e.created_at DESC NULLS LAST
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'status', 'reprecal_own_mesa',
      'message', 'Este NSS ya tiene un expediente activo asignado a ti. Puedes volver a precalificarlo; el resultado se actualizará en el mismo expediente.',
      'expediente_id', v_exp_id,
      'programa', v_exp_programa,
      'programa_actual', v_exp_programa,
      'programa_solicitado', p_programa,
      'cambio_programa', false,
      'nss', v_nss,
      'reprecalificacion_pendiente_id', v_pendiente
    );
  END IF;

  SELECT e.id, e.asesor_id, e.programa, e.reprecalificacion_pendiente_id
  INTO v_exp_id, v_exp_asesor, v_exp_programa, v_pendiente
  FROM public.expedientes e
  WHERE e.organization_id = v_org
    AND e.nss = v_nss
    AND ((e.programa = 'subcuenta') = (p_programa = 'subcuenta'))
    AND e.asesor_id = v_actor
    AND e.deleted_at IS NULL
    AND e.ciclo_estado = 'activo'
  ORDER BY e.created_at DESC NULLS LAST
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'status', 'reprecal_change_programa',
      'message', 'Puedes solicitar cambio de programa sobre el mismo expediente. El programa y monto vigentes no cambian hasta que el Editor apruebe.',
      'expediente_id', v_exp_id,
      'programa', v_exp_programa,
      'programa_actual', v_exp_programa,
      'programa_solicitado', p_programa,
      'cambio_programa', true,
      'nss', v_nss,
      'reprecalificacion_pendiente_id', v_pendiente
    );
  END IF;

  -- P179: otros expedientes pre-Mesa de asesores distintos no bloquean.
  -- Al enviarse uno a Mesa, el filtro post-Mesa arriba toma precedencia.
  -- El propio expediente pre-Mesa se reutiliza por la rama B precedente.
  RETURN jsonb_build_object(
    'status', 'ok_create',
    'message', 'Puedes crear una nueva precalificación.',
    'nss', v_nss,
    'programa', p_programa,
    'programa_solicitado', p_programa,
    'cambio_programa', false
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_expediente(p_programa programa, p_nss text, p_cliente_nombre text, p_telefono_cliente text, p_direccion_opcional text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_actor_id UUID;
  v_actor_role public.app_role;
  v_org_id UUID;
  v_tipo_asesor public.tipo_asesor_origen;
  v_origen_mesa public.origen_mesa;
  v_nss TEXT;
  v_telefono TEXT;
  v_nombre TEXT;
  v_direccion TEXT;
  v_expediente_id UUID;
  v_created_at TIMESTAMPTZ;
BEGIN
  v_actor_id := public.current_profile_id();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'create_expediente: usuario no autenticado'
      USING ERRCODE = '42501';
  END IF;

  SELECT p.app_role, p.organization_id, p.tipo_asesor_origen
  INTO v_actor_role, v_org_id, v_tipo_asesor
  FROM public.profiles p
  WHERE p.id = v_actor_id
    AND p.active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'create_expediente: perfil no encontrado o inactivo'
      USING ERRCODE = '42501';
  END IF;

  IF v_actor_role <> 'asesor' THEN
    RAISE EXCEPTION 'create_expediente: rol no autorizado (%)', v_actor_role
      USING ERRCODE = '42501';
  END IF;

  IF p_programa IS NULL THEN
    RAISE EXCEPTION 'create_expediente: programa es obligatorio'
      USING ERRCODE = '22023';
  END IF;

  v_nombre := btrim(COALESCE(p_cliente_nombre, ''));
  IF v_nombre = '' THEN
    RAISE EXCEPTION 'create_expediente: el nombre del cliente es obligatorio'
      USING ERRCODE = '22023';
  END IF;

  v_nss := public.normalize_nss_mexico(p_nss);
  IF v_nss IS NULL OR v_nss !~ '^[0-9]{11}$' THEN
    RAISE EXCEPTION 'create_expediente: el NSS debe tener exactamente 11 dígitos'
      USING ERRCODE = '22023';
  END IF;

  v_telefono := btrim(COALESCE(p_telefono_cliente, ''));
  IF v_telefono !~ '^[0-9]{10}$' THEN
    RAISE EXCEPTION 'create_expediente: el teléfono debe tener exactamente 10 dígitos'
      USING ERRCODE = '22023';
  END IF;

  v_direccion := COALESCE(btrim(COALESCE(p_direccion_opcional, '')), '');

  v_origen_mesa := COALESCE(v_tipo_asesor::text, 'interno')::public.origen_mesa;

  IF p_programa = 'subcuenta' AND public.ssv_nss_con_documentos(v_org_id, v_nss) THEN
    RAISE EXCEPTION 'Este NSS ya tiene documentación cargada en Subcuenta de vivienda. Continúa con el expediente existente; no se puede crear otra precalificación de Subcuenta.'
      USING ERRCODE = '23505';
  END IF;

  IF public.nss_bloqueado_en_mesa(v_org_id, v_nss, p_programa, NULL) THEN
    RAISE EXCEPTION 'create_expediente: Este NSS ya tiene un expediente enviado a Mesa.'
      USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.expedientes (
    organization_id,
    asesor_id,
    programa,
    nss,
    cliente_nombre,
    telefono_cliente,
    direccion_opcional,
    origen_mesa,
    ciclo_estado,
    submitted_to_mesa,
    etapa_actual,
    subestado,
    deleted_at
  ) VALUES (
    v_org_id,
    v_actor_id,
    p_programa,
    v_nss,
    v_nombre,
    v_telefono,
    v_direccion,
    v_origen_mesa,
    'activo',
    false,
    1,
    'pendiente',
    NULL
  )
  RETURNING id, created_at INTO v_expediente_id, v_created_at;

  INSERT INTO public.editor_decisions (
    expediente_id,
    organization_id,
    decision,
    monto_aprobado,
    notas_revision
  ) VALUES (
    v_expediente_id,
    v_org_id,
    'pendiente',
    NULL,
    ''
  );

  PERFORM public.log_action(
    v_org_id,
    v_actor_id,
    v_actor_role,
    'expediente.create',
    'expediente',
    v_expediente_id,
    jsonb_build_object(
      'programa', p_programa,
      'nss', v_nss,
      'cliente_nombre', v_nombre,
      'telefono_cliente', v_telefono,
      'origen_mesa', v_origen_mesa,
      'asesor_id', v_actor_id,
      'organization_id', v_org_id,
      'etapa_actual', 1,
      'subestado', 'pendiente',
      'ciclo_estado', 'activo'
    )
  );

  RETURN jsonb_build_object(
    'id', v_expediente_id,
    'organization_id', v_org_id,
    'asesor_id', v_actor_id,
    'origen_mesa', v_origen_mesa,
    'programa', p_programa,
    'nss', v_nss,
    'cliente_nombre', v_nombre,
    'telefono_cliente', v_telefono,
    'direccion_opcional', v_direccion,
    'etapa_actual', 1,
    'subestado', 'pendiente',
    'ciclo_estado', 'activo',
    'submitted_to_mesa', false,
    'created_at', v_created_at
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.create_expediente_for_asesor(p_asesor_id uuid, p_programa programa, p_nss text, p_cliente_nombre text, p_telefono_cliente text, p_direccion_opcional text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_actor_id uuid;
  v_actor_role public.app_role;
  v_org_id uuid;
  v_target public.profiles%ROWTYPE;
  v_origen_mesa public.origen_mesa;
  v_nss text;
  v_telefono text;
  v_nombre text;
  v_direccion text;
  v_expediente_id uuid;
  v_created_at timestamptz;
BEGIN
  v_actor_id := public.current_profile_id();
  IF v_actor_id IS NULL THEN
    RAISE EXCEPTION 'create_expediente_for_asesor: usuario no autenticado'
      USING ERRCODE = '42501';
  END IF;

  SELECT p.app_role, p.organization_id
  INTO v_actor_role, v_org_id
  FROM public.profiles p
  WHERE p.id = v_actor_id
    AND p.active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'create_expediente_for_asesor: perfil no encontrado o inactivo'
      USING ERRCODE = '42501';
  END IF;

  IF v_actor_role <> 'asesor' THEN
    RAISE EXCEPTION 'create_expediente_for_asesor: rol no autorizado (%)', v_actor_role
      USING ERRCODE = '42501';
  END IF;

  IF NOT public.profile_has_capability(v_actor_id, 'create_for_any_advisor') THEN
    RAISE EXCEPTION 'create_expediente_for_asesor: sin capability create_for_any_advisor'
      USING ERRCODE = '42501';
  END IF;

  IF p_asesor_id IS NULL THEN
    RAISE EXCEPTION 'create_expediente_for_asesor: p_asesor_id es obligatorio'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_target
  FROM public.profiles p
  WHERE p.id = p_asesor_id
    AND p.active = true
    AND p.app_role = 'asesor'
    AND p.organization_id = v_org_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'create_expediente_for_asesor: asesor destino inválido o fuera de organización'
      USING ERRCODE = '42501';
  END IF;

  IF p_asesor_id IS DISTINCT FROM v_actor_id
     AND NOT public.asesor_comparten_equipo_activo(v_actor_id, p_asesor_id) THEN
    RAISE EXCEPTION 'create_expediente_for_asesor: asesor destino fuera de equipo compartido'
      USING ERRCODE = '42501';
  END IF;

  IF p_programa IS NULL THEN
    RAISE EXCEPTION 'create_expediente_for_asesor: programa es obligatorio'
      USING ERRCODE = '22023';
  END IF;

  v_nombre := btrim(COALESCE(p_cliente_nombre, ''));
  IF v_nombre = '' THEN
    RAISE EXCEPTION 'create_expediente_for_asesor: el nombre del cliente es obligatorio'
      USING ERRCODE = '22023';
  END IF;

  v_nss := public.normalize_nss_mexico(p_nss);
  IF v_nss IS NULL OR v_nss !~ '^[0-9]{11}$' THEN
    RAISE EXCEPTION 'create_expediente_for_asesor: el NSS debe tener exactamente 11 dígitos'
      USING ERRCODE = '22023';
  END IF;

  v_telefono := btrim(COALESCE(p_telefono_cliente, ''));
  IF v_telefono !~ '^[0-9]{10}$' THEN
    RAISE EXCEPTION 'create_expediente_for_asesor: el teléfono debe tener exactamente 10 dígitos'
      USING ERRCODE = '22023';
  END IF;

  v_direccion := COALESCE(btrim(COALESCE(p_direccion_opcional, '')), '');

  -- origen_mesa desde el TARGET (no el actor)
  v_origen_mesa := COALESCE(v_target.tipo_asesor_origen::text, 'interno')::public.origen_mesa;

  IF p_programa = 'subcuenta' AND public.ssv_nss_con_documentos(v_org_id, v_nss) THEN
    RAISE EXCEPTION 'Este NSS ya tiene documentación cargada en Subcuenta de vivienda. Continúa con el expediente existente; no se puede crear otra precalificación de Subcuenta.'
      USING ERRCODE = '23505';
  END IF;

  IF public.nss_bloqueado_en_mesa(v_org_id, v_nss, p_programa, NULL) THEN
    RAISE EXCEPTION 'create_expediente_for_asesor: Este NSS ya tiene un expediente enviado a Mesa.'
      USING ERRCODE = '23505';
  END IF;

  -- P179: otro asesor pre-Mesa NO bloquea.
  -- Sólo evitamos duplicar el mismo NSS+programa para el mismo asesor destino.
  IF EXISTS (
    SELECT 1
    FROM public.expedientes e
    WHERE e.organization_id = v_org_id
      AND e.nss = v_nss
      AND e.programa = p_programa
      AND e.asesor_id = p_asesor_id
      AND e.ciclo_estado = 'activo'
      AND e.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'create_expediente_for_asesor: el asesor destino ya tiene un expediente activo con ese NSS y programa'
      USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.expedientes (
    organization_id,
    asesor_id,
    programa,
    nss,
    cliente_nombre,
    telefono_cliente,
    direccion_opcional,
    origen_mesa,
    ciclo_estado,
    submitted_to_mesa,
    etapa_actual,
    subestado,
    deleted_at
  ) VALUES (
    v_org_id,
    p_asesor_id,
    p_programa,
    v_nss,
    v_nombre,
    v_telefono,
    v_direccion,
    v_origen_mesa,
    'activo',
    false,
    1,
    'pendiente',
    NULL
  )
  RETURNING id, created_at INTO v_expediente_id, v_created_at;

  INSERT INTO public.editor_decisions (
    expediente_id,
    organization_id,
    decision,
    monto_aprobado,
    notas_revision
  ) VALUES (
    v_expediente_id,
    v_org_id,
    'pendiente',
    NULL,
    ''
  );

  PERFORM public.log_action(
    v_org_id,
    v_actor_id,
    v_actor_role,
    'expediente.create',
    'expediente',
    v_expediente_id,
    jsonb_build_object(
      'programa', p_programa,
      -- Sin NSS completo (requisito alta delegada); solo sufijo de auditoría.
      'nss_sufijo', right(v_nss, 4),
      'origen_mesa', v_origen_mesa,
      'asesor_id', p_asesor_id,
      'target_asesor_id', p_asesor_id,
      'organization_id', v_org_id,
      'etapa_actual', 1,
      'subestado', 'pendiente',
      'ciclo_estado', 'activo',
      'created_for_any_advisor', true
    )
  );

  RETURN jsonb_build_object(
    'id', v_expediente_id,
    'organization_id', v_org_id,
    'asesor_id', p_asesor_id,
    'origen_mesa', v_origen_mesa,
    'programa', p_programa,
    'nss', v_nss,
    'cliente_nombre', v_nombre,
    'telefono_cliente', v_telefono,
    'direccion_opcional', v_direccion,
    'etapa_actual', 1,
    'subestado', 'pendiente',
    'ciclo_estado', 'activo',
    'submitted_to_mesa', false,
    'created_at', v_created_at
  );
END;
$function$;
