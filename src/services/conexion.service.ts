
import { spawn } from 'child_process';

export const SERVIDORES_PERMITIDOS = new Set([
  '127.0.0.1',
  'localhost',
  'proveedor.origen.com',
]);

export interface ResultadoConexion {
  comando: string;
  salida: string;
  error: string | null;
}

/**
 * Comprueba si un host está autorizado.
 */
export function hostPermitido(host: string): boolean {
  return SERVIDORES_PERMITIDOS.has(host);
}

/**
 * Ejecuta ping sin utilizar un shell.
 */
export function probarConexion(
  host: string,
): Promise<ResultadoConexion> {
  if (!hostPermitido(host)) {
    throw new Error('Servidor no permitido.');
  }

  const argumentos = ['-c', '3', host];

  return new Promise((resolve, reject) => {
    const proceso = spawn('ping', argumentos, { shell: false });

    let salida = '';
    let errorSalida = '';

    proceso.stdout.on('data', (fragmento) => {
      salida += fragmento.toString();
    });

    proceso.stderr.on('data', (fragmento) => {
      errorSalida += fragmento.toString();
    });

    proceso.on('error', reject);

    proceso.on('close', (codigo) => {
      resolve({
        comando: `ping ${argumentos.join(' ')}`,
        salida,
        error:
          errorSalida ||
          (codigo === 0 ? null : `ping finalizó con código ${codigo}`),
      });
    });
  });
}
