import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock('child_process', () => ({ spawn: mocks.spawn }));

import { probarConexion } from '../src/services/conexion.service';

describe('TFGCO-7 CA-3: servicio de conexión segura', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('rechaza un host no permitido sin iniciar procesos', () => {
    expect(() => probarConexion('no-permitido.invalid')).toThrow('Servidor no permitido.');
    expect(mocks.spawn).not.toHaveBeenCalled();
  });

  it('ejecuta el host permitido con argumentos separados y sin shell', async () => {
    const proceso = Object.assign(new EventEmitter(), {
      stdout: new PassThrough(),
      stderr: new PassThrough(),
    });
    mocks.spawn.mockReturnValue(proceso);

    const resultado = probarConexion('localhost');
    expect(mocks.spawn).toHaveBeenCalledOnce();
    expect(mocks.spawn).toHaveBeenCalledWith(
      'ping', ['-c', '3', 'localhost'], { shell: false },
    );
    proceso.emit('close', 0);
    await expect(resultado).resolves.toMatchObject({ error: null });
  });
});
