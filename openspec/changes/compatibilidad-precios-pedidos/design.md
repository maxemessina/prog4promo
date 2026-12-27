# Diseno propuesto: precios, pedidos y datos existentes

**Pendiente de revision y aprobacion.** Las decisiones siguientes son una
propuesta; no hay autorizacion para implementar ni migrar datos por aprobar
automaticamente este documento.

## Una regla y aritmetica exacta

Conservar `calcularPrecio` como regla compartida por catalogo y pedidos.
Proponer que sus calculos con componentes decimales admitidos sean exactos,
sin duplicar la formula en resolvers, SQL o clientes. Antes de convertir a
`number`, realizar las operaciones en centavos enteros o con una tecnica
decimal exacta capaz de detectar desbordes sin perder precision.

Por ejemplo, base `0.03`, tres gramos y `0.99` por gramo producen exactamente
`3`, no `2.9999999999999996`. No se redondean precios fraccionarios para
hacerlos entrar en `Int`. El dominio compartido debe conservar el soporte
existente de importes fraccionarios para consumidores REST durante la
transicion; son los limites del contrato GraphQL los que deben comprobarse,
sin cambiar silenciosamente los valores historicos.

El pedido usa precios obtenidos del servidor, no importes del cliente.
Valida cada precio, cada multiplicacion por cantidad y la suma exacta de
todos los items, incluso si hay productos repetidos. Debe validar antes del
primer `INSERT` y dentro de la transaccion que protege la escritura. La
seleccion y la persistencia deben usar los mismos precios aun con ediciones
concurrentes: proteger las filas consultadas hasta confirmar o revertir la
transaccion y probar la carrera en PostgreSQL aislado.

## Almacenamiento y despliegue

Propuesta: ampliar `pedido_items.precio_unitario` a `NUMERIC(12,2)`. Este
tipo admite el maximo `Int` de GraphQL y preserva los centavos historicos.
Actualizar tanto el esquema de bases nuevas como una migracion explicita
para bases existentes: los scripts de inicializacion no se vuelven a
ejecutar automaticamente en un volumen ya creado. Comprobar la estructura
real de cada entorno; no asumir que coincide con el repositorio.

Desplegar primero el esquema compatible y solo despues el codigo que pueda
escribir precios superiores al limite anterior. Evaluar bloqueo y duracion
del `ALTER TABLE` en una copia aislada; coordinar ventana y respaldo. Antes de
volver al esquema anterior, comprobar que todos los precios unitarios
persistidos entran exactamente en `NUMERIC(10,2)`. Si alguno no entra, no
reducir la columna ni truncar: conservar el esquema ampliado y evaluar un
rollback compatible de aplicacion o un plan aprobado por el equipo.

## Diagnostico de historicos

Propuesta: primero ejecutar un diagnostico de solo lectura en una copia
aislada representativa. No hay evidencia en este repositorio de los valores
reales; cero incompatibilidades en fixtures no prueba que produccion sea
compatible. Antes del corte, repetir la comprobacion en el entorno de
destino con autorizacion, sin modificarlo ni publicar datos privados; guardar
conteos y evidencia sin nombres, credenciales ni datos de clientes.

La comprobacion debe abarcar:

1. Productos activos: campos requeridos, tipos y variedades, limites de
   texto en unidades UTF-16, gramos y componentes monetarios de la spec 35,
   y precio final exacto entre 0 y 2147483647. `char_length` de PostgreSQL
   no equivale por si solo a unidades UTF-16 para todos los caracteres.
2. Productos inactivos vinculados a pedidos historicos: verificar que los
   campos de `Producto` expuestos al leer esos pedidos, incluido su precio
   actual calculado, sean representables. No omitirlos por estar inactivos.
3. Pedidos e items existentes accesibles por GraphQL: comprobar que el total
   persistido y cada `cantidad * precio_unitario` sean enteros representables
   en `Int`, sin alterar ninguno. El precio unitario historico puede ser
   fraccionario si el subtotal resultante es representable.
4. Estructura real de la columna, volumen, permisos y todos los escritores
   conocidos, incluidos REST, scripts y procesos externos. El inventario
   local no demuestra que no existan otros.

Los calculos de auditoria deben ser exactos. El subtotal historico se calcula
con el precio unitario guardado al comprar, no con el precio actual del
producto; no se reescriben pedidos para hacer coincidir ambas cifras.

Si hay incompatibilidades, se bloquea el despliegue del nuevo flujo de
escritura y retiro REST hasta que el equipo acuerde y revise por separado
un tratamiento de cada categoria y se verifique nuevamente. No redondear,
borrar, ocultar ni modificar datos automaticamente. La propuesta no decide
una remediacion de negocio ni declara compatibles los datos reales.

Para evitar una carrera entre el diagnostico y el corte, el equipo debe
acordar una ventana que detenga todos los escritores capaces de introducir
incompatibilidades, repetir la comprobacion despues de detenerlos y mantener
el bloqueo hasta que todos los escritores activos respeten el contrato.
No retirar la ruta REST ni habilitar la nueva escritura mientras falte esa
garantia. Si no puede garantizarse, se pospone el corte.

## Pruebas y seguridad

Por cada criterio, la primera prueba debe fallar por comportamiento ausente
y confirmarse en un commit rojo separado antes de implementar. Cubrir los
limites exactos, duplicados, transacciones, precision y concurrencia con
datos aislados, ademas de las regresiones de precios, pedidos y REST.
Mantener autorizacion, CSRF, errores genericos y SQL parametrizado. El
diagnostico y las migraciones se prueban primero en recursos descartables,
sin tocar bases o volumenes compartidos.
