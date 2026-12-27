
import { createHash } from 'node:crypto';

const VENTANA_MS = 15 * 60 * 1000;
const MAX_INTENTOS = 5;

interface Contador {
  intentos: number;
  venceEn: number;
}

const intentosPorIp = new Map<string, Contador>();
const intentosPorCuenta = new Map<string, Contador>();

function obtenerContador(
  mapa: Map<string, Contador>,
  clave: string,
  ahora: number,
): Contador {
  let contador = mapa.get(clave);

  if (!contador || contador.venceEn <= ahora) {
    contador = {
      intentos: 0,
      venceEn: ahora + VENTANA_MS,
    };
    mapa.set(clave, contador);
  }

  return contador;
}

function obtenerClaveCuenta(usuario: string): string {
  return createHash('sha256')
    .update(usuario.trim().toLowerCase())
    .digest('hex');
}

export function loginPermitido(ip: string, usuario: string): boolean {
  const ahora = Date.now();
  const cuenta = obtenerClaveCuenta(usuario);

  const contadorIp = obtenerContador(intentosPorIp, ip, ahora);
  const contadorCuenta = obtenerContador(intentosPorCuenta, cuenta, ahora);

  return (
    contadorIp.intentos < MAX_INTENTOS &&
    contadorCuenta.intentos < MAX_INTENTOS
  );
}

export function registrarFalloLogin(ip: string, usuario: string): void {
  const ahora = Date.now();
  const cuenta = obtenerClaveCuenta(usuario);

  const contadorIp = obtenerContador(intentosPorIp, ip, ahora);
  const contadorCuenta = obtenerContador(intentosPorCuenta, cuenta, ahora);

  contadorIp.intentos++;
  contadorCuenta.intentos++;
}
