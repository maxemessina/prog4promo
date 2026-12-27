/**
 * Catálogo de la Cafetería Origen.
 *
 * Tabla de precios tomada de la consigna del parcial:
 *   Expreso  -> precioBase 2500   |  Pocillo 18g · Mediano 27g · Taza grande 36g
 *   Filtrado -> precioBase 3200   |  Pocillo  6g · Mediano 15g · Taza grande 25g
 *   Pastelería -> Muffin 2500 · Torta selva negra 4200
 *
 * Precio por gramo: Brasil 140 · Colombia 180 · Etiopía 240
 * Precio final de un café = gramos x precioPorGramo + precioBase
 */

import type { DatosProducto, Numerico, TipoProducto, Variedad } from './tipos';

interface Tamano {
  tamano: string;
  gramos: number;
}

export const PRECIO_POR_GRAMO: Record<Variedad, number> = {
  Brasil: 140,
  Colombia: 180,
  'Etiopía': 240,
};

export const NOTAS_ORIGEN: Record<Variedad, string> = {
  Brasil: 'Acidez baja, cuerpo denso, notas de avellana.',
  Colombia: 'Acidez media, cuerpo equilibrado, notas cítricas y florales.',
  'Etiopía': 'Acidez muy viva, cuerpo ligero, notas frutales.',
};

const TAMANOS_EXPRESO: Tamano[] = [
  { tamano: 'Pocillo', gramos: 18 },
  { tamano: 'Mediano', gramos: 27 },
  { tamano: 'Taza grande', gramos: 36 },
];

const TAMANOS_FILTRADO: Tamano[] = [
  { tamano: 'Pocillo', gramos: 6 },
  { tamano: 'Mediano', gramos: 15 },
  { tamano: 'Taza grande', gramos: 25 },
];

function construirCatalogo(): DatosProducto[] {
  const productos: DatosProducto[] = [];

  const cafes: [TipoProducto, number, Tamano[]][] = [
    ['espresso', 2500, TAMANOS_EXPRESO],
    ['filtrado', 3200, TAMANOS_FILTRADO],
  ];

  for (const [tipo, base, tamanos] of cafes) {
    for (const variedad of Object.keys(PRECIO_POR_GRAMO) as Variedad[]) {
      for (const t of tamanos) {
        const precioPorGramo = PRECIO_POR_GRAMO[variedad];
        const nombre = `${tipo === 'espresso' ? 'Espresso' : 'Filtrado'} ${t.tamano} ${variedad}`;
        productos.push({
          nombre,
          tipo,
          variedad,
          tamano: t.tamano,
          gramos: t.gramos,
          precio_base: base,
          precio_por_gramo: precioPorGramo,
          descripcion: `${t.gramos} g de café ${variedad}. ${NOTAS_ORIGEN[variedad]}`,
        });
      }
    }
  }

  productos.push({
    nombre: 'Muffin de chocolate',
    tipo: 'pasteleria',
    variedad: null,
    tamano: null,
    gramos: null,
    precio_base: 2500,
    precio_por_gramo: 0,
    descripcion: 'Muffin recién horneado con chips de chocolate.',
  });

  productos.push({
    nombre: 'Porción de torta selva negra',
    tipo: 'pasteleria',
    variedad: null,
    tamano: null,
    gramos: null,
    precio_base: 4200,
    precio_por_gramo: 0,
    descripcion: 'Porción de torta selva negra con crema y cereza.',
  });

  return productos;
}

export const MAX_INT_GRAPHQL = 2147483647;
const MAX_INT_GRAPHQL_BIGINT = 2147483647n;

interface DecimalExacto {
  valor: bigint;
  escala: number;
}

function parsearDecimalExacto(entrada: Numerico | null | undefined): DecimalExacto | null {
  if (entrada === null || entrada === undefined) {
    return { valor: 0n, escala: 0 };
  }
  const texto = typeof entrada === 'number'
    ? (Number.isFinite(entrada) ? String(entrada) : '')
    : entrada.trim();

  const coincidencia = texto.match(/^([+-]?)(\d+)(?:\.(\d+))?$/);
  if (!coincidencia) return null;

  const [, signo, entera, fraccion = ''] = coincidencia;
  const digitos = `${entera}${fraccion}`;
  const valorAbsoluto = BigInt(digitos);
  return {
    valor: signo === '-' ? -valorAbsoluto : valorAbsoluto,
    escala: fraccion.length,
  };
}

function potenciaDiez(exponente: number): bigint {
  return 10n ** BigInt(exponente);
}

function decimalExactoANumero(valor: bigint, escala: number): number {
  if (escala === 0) return Number(valor);
  const divisor = potenciaDiez(escala);
  if (valor % divisor === 0n) {
    return Number(valor / divisor);
  }
  const negativo = valor < 0n;
  const absoluto = negativo ? -valor : valor;
  const entera = absoluto / divisor;
  const fraccion = (absoluto % divisor).toString().padStart(escala, '0').replace(/0+$/, '');
  return Number(`${negativo ? '-' : ''}${entera.toString()}.${fraccion}`);
}

export function parsearImporteCentavos(entrada: Numerico | null | undefined): bigint | null {
  const decimal = parsearDecimalExacto(entrada);
  if (!decimal) return null;
  if (decimal.escala <= 2) {
    return decimal.valor * potenciaDiez(2 - decimal.escala);
  }
  const factor = potenciaDiez(decimal.escala - 2);
  if (decimal.valor % factor !== 0n) return null;
  return decimal.valor / factor;
}

export function calcularPrecioCentavos(producto: {
  gramos: number | null;
  precio_por_gramo: Numerico;
  precio_base: Numerico;
}): bigint | null {
  const gramosNumero = producto.gramos ?? 0;
  if (!Number.isInteger(gramosNumero)) return null;
  const base = parsearImporteCentavos(producto.precio_base);
  const porGramo = parsearImporteCentavos(producto.precio_por_gramo);
  if (base === null || porGramo === null) return null;
  return BigInt(gramosNumero) * porGramo + base;
}

export function centavosAEnteroGraphql(centavos: bigint): number | null {
  if (centavos < 0n || centavos % 100n !== 0n) return null;
  const entero = centavos / 100n;
  if (entero > MAX_INT_GRAPHQL_BIGINT) return null;
  return Number(entero);
}

export function calcularPrecioGraphql(producto: {
  gramos: number | null;
  precio_por_gramo: Numerico;
  precio_base: Numerico;
}): number | null {
  const centavos = calcularPrecioCentavos(producto);
  if (centavos === null) return null;
  return centavosAEnteroGraphql(centavos);
}

/**
 * Calcula el precio final de un producto con aritmética decimal exacta.
 * Regla: costo del café (gramos x precio por gramo) + precio base.
 */
export function calcularPrecio(producto: {
  gramos: number | null;
  precio_por_gramo: Numerico;
  precio_base: Numerico;
}): number {
  const gramosNumero = producto.gramos ?? 0;
  const base = parsearDecimalExacto(producto.precio_base);
  const porGramo = parsearDecimalExacto(producto.precio_por_gramo);
  if (Number.isInteger(gramosNumero) && base && porGramo) {
    const escala = Math.max(base.escala, porGramo.escala);
    const baseEscalada = base.valor * potenciaDiez(escala - base.escala);
    const porGramoEscalado = porGramo.valor * potenciaDiez(escala - porGramo.escala);
    const totalEscalado = BigInt(gramosNumero) * porGramoEscalado + baseEscalada;
    return decimalExactoANumero(totalEscalado, escala);
  }
  const gramos = Number(producto.gramos || 0);
  const precioPorGramo = Number(producto.precio_por_gramo || 0);
  const precioBase = Number(producto.precio_base || 0);
  return gramos * precioPorGramo + precioBase;
}

export const CATALOGO = construirCatalogo();
