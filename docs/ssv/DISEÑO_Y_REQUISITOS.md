# Recuperación de Subcuenta de Vivienda · ConCasa CRM

## Alcance de esta primera entrega
Prototipo interactivo aislado, no operativo. Dos entradas de navegación y dos rutas: /asesor/ssv y /admin/ssv. El flag NEXT_PUBLIC_SSV_PREVIEW_ENABLED debe permanecer apagado en producción. Se permiten únicamente datos ficticios; el estado vive en memoria. El selector de vistas demuestra el traspaso asesor → Admin sin persistir ningún expediente. No se solicita ni almacena información de acceso de Infonavit ni claves bancarias.

## Fuentes y decisiones
- Checklist_Recupera_SSV.docx, revisión 26.10.19: fecha, broker, asesor, comisión, nombre, NSS, teléfonos, domicilio, ocupación, activo/inactivo, referencias, antecedentes HSBC (cuenta/adeudo/tarjeta/tipo), comentarios.
- Lista de documentos de la imagen: 9 categorías, 8 obligatorias propuestas y acceso/información de Mi Cuenta Infonavit opcional según la nota explícita del checklist. No contraseñas; captura autorizada de datos pertinentes. PDF escaneado para documentos, imagen para evidencia del cliente con INE y carta firmada.
- Aviso de privacidad: nombre, fecha, firma y consentimiento expreso. El contacto ARCO y sitio web siguen como marcadores; validar razón social y completar antes de usar con clientes. El aviso contempla datos adicionales (CURP, RFC, acta, nómina, datos bancarios, etc.), pero la lista inicial no los exige; no se recaban en esta primera versión sin confirmar necesidad y finalidad.
- Carta compromiso: comisión porcentual, fecha, firma de derechohabiente y consultor; describe un procedimiento y plazo aproximado 4–6 meses, DAP, HSBC, pagaré y comisión al concluir. Estos son contenidos del formato entregado, no validación de legalidad, viabilidad ni promesa de pago. No automatizar trámites, disposiciones, pagarés o cobros. Requiere revisión jurídica antes de la operación; conserva las fuentes sin reescribirlas.
- Saldo informado, fecha de consulta, cálculo ilustrativo de comisión y remanente son propuestas de UX. No aplicar mínimos ni criterios de elegibilidad no confirmados por documentos. El formulario usa validaciones propuestas para revisión de negocio; teléfono fijo y saldo opcionales.

## Siguiente fase (no implementada ni autorizada para producción)
1. Validar procedimiento con jurídico, formatos vigentes, consentimiento previo, privacidad, retención, canal ARCO y necesidad de datos de referencias.
2. Migración independiente en entorno de pruebas: solicitudes con owner/organización, documentos versionados, estado de revisión por archivo, eventos de auditoría. RLS: asesor propio activo; super_admin de la misma organización; sin acceso anon ni usuarios de otros roles. Datos separados de expedientes Mejoravit y Compra de casas.
3. Bucket privado, rutas opacas, políticas por expediente y organización, firma temporal, validación real MIME/tamaño/contenido, escaneo de seguridad, reemplazos con historial. No subir credenciales o archivos reales hasta aprobar seguridad.
4. RPC transaccionales para enviar/reabrir/validar/devolver; validar en servidor requisitos y consentimiento, bloquear escrituras no autorizadas, verificar existencia de archivos. No cambiar estados administrativos con acceso directo.
5. Pruebas de aislamiento y de subida/reemplazo, corrección, lectura, borrado/retención y permisos. Pruebas de navegación existente, build y despliegue controlado con flag apagado.
6. Activación con asesor piloto y Admin, datos ficticios primero. No hay modificación de Supabase, agendas ni flujos existentes en la primera entrega.
