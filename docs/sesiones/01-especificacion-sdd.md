# Sesión 01 — Especificación SDD (OpenSpec)

- **Tipo:** Especificación SDD (previa a implementación)
- **Herramienta SDD:** OpenSpec (`openspec/changes/`)
- **Alcance:** Retiro seguro de REST (`completar-retiro-rest`), actualización de
  contrato CSRF (`specs/08-sesion` y `specs/34-frontend-admin`), límites de
  productos (`35-panel-restante`) y compatibilidad de precios/pedidos/históricos
  (`compatibilidad-precios-pedidos`).
- **PRs revisados y aprobados antes de implementar:**
  - PR #28 (`cdf2607`): `spec/tfgco-17-retiro-rest` (`fe84f04`)
  - PR #29 (`480e310`): `spec/tfgco-17-actualizar-csrf` (`e715113`)
  - PR #30 (`69ad1bc`): `spec/tfgco-17-limites-productos` (`0305ff6`)
  - PR #31 (`2bb271b`): `spec/tfgco-17-rango-pedidos-historicos` (`cc86160`)

## Resumen del intercambio (sanitizado, sin credenciales ni secretos)

1. **Usuario → Agente:** Especificar qué falta migrar del panel administrativo
   antes de poder retirar las rutas REST funcionales, respetando los controles de
   seguridad del TP4 y sin modificar datos históricos automáticamente.
2. **Agente → Usuario:** Inventarió los endpoints aún usados por el panel
   (`productos`, reportes de resumen/variedad, cambio de contraseña propia,
   diagnóstico y `/api/csrf-token`) y redactó `openspec/changes/completar-retiro-rest/`
   (`proposal.md`, `design.md`, `tasks.md` y specs `35-panel-restante`,
   `36-bootstrap-csrf`, `37-retiro-rest`) con criterios numerados `CA-1` a `CA-20`,
   SDL propuesto, errores con `extensions.code` y tareas verificables.
3. **Revisión crítica detectada en la sesión:**
   - Al preparar los tests de `CA-12`/`CA-14`, se advirtió que las specs previas
     `08-sesion` y `34-frontend-admin` todavía referenciaban `GET /api/csrf-token`.
     En lugar de forzar el cambio en código, se frenó y se abrió **PR #29** para
     enmendar esas specs con aprobación del equipo.
   - Al analizar el rango `Int` de GraphQL (`0..2147483647`) frente a los
     componentes `NUMERIC(10,2)` de productos y `pedido_items.precio_unitario`,
     se detectó que precios válidos podían producir subtotales o totales fuera de
     `Int` o errores de punto flotante (`0.03 + 3 * 0.99 = 2.9999999999999996`).
     Se redactaron las enmiendas **PR #30** (límites UTF-16 y precio final
     exacto) y **PR #31** (`compatibilidad-precios-pedidos`: specs `03-precio`
     CA-4..CA-6, `04-crear-pedido` CA-7..CA-12 y `38-compatibilidad-historica`
     CA-1..CA-4), quedando bloqueada la implementación hasta su aprobación.
4. **Aprobación:** `priarrimada4` revisó y mergeó los PRs #28, #29, #30 y #31 en
   `feat/tfgco-17-integracion`, habilitando el inicio del ciclo TDD.
