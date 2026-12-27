import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

type Evento = { preventDefault: () => void };
type Escucha = (evento: Evento) => void | Promise<void>;

class Elemento {
  value = '';
  className = '';
  textContent = '';
  children: Elemento[] = [];
  escuchas: Record<string, Escucha> = {};
  reset = vi.fn();

  addEventListener(tipo: string, escucha: Escucha) {
    this.escuchas[tipo] = escucha;
  }

  appendChild(elemento: Elemento) {
    this.children.push(elemento);
  }

  append(...elementos: Elemento[]) {
    this.children.push(...elementos);
  }

  replaceChildren(...elementos: Elemento[]) {
    this.children = elementos;
  }
}

async function iniciarPagina(resenas: Array<{ autor: string; texto: string; puntaje: number }> = []) {
  const elementos = new Map<string, Elemento>();
  const elemento = (selector: string) => {
    let actual = elementos.get(selector);
    if (!actual) {
      actual = new Elemento();
      elementos.set(selector, actual);
    }
    return actual;
  };

  const consultar = vi.fn(async (operacion: string) => {
    if (operacion.includes('ProductosPublicos')) return { productos: [] };
    if (operacion.includes('ResenasPublicas')) return { resenas };
    return { crearResena: { id: '1' } };
  });

  const document = {
    readyState: 'complete',
    querySelector: elemento,
    querySelectorAll: () => [],
    createElement: () => new Elemento(),
  };

  vm.runInNewContext(
    readFileSync(path.join(process.cwd(), 'src/public/js/app.js'), 'utf8'),
    {
      document,
      window: { consultar },
      localStorage: { getItem: () => null, setItem: vi.fn() },
    },
  );
  await vi.waitFor(() => expect(consultar).toHaveBeenCalledTimes(2));
  consultar.mockClear();
  return { elemento, consultar };
}

describe('TFGCO-6 CA-4: texto de reseña en el formulario', () => {
  it('envía el texto original con espacios y marcado sin modificarlo', async () => {
    const { elemento, consultar } = await iniciarPagina();
    const texto = '  Excelente <café>  ';
    elemento('#resena-texto').value = texto;
    elemento('#resena-calificacion').value = '5';

    await elemento('#form-resena').escuchas.submit({ preventDefault: vi.fn() });

    expect(consultar).toHaveBeenCalledWith(
      expect.stringContaining('mutation CrearResenaPublica'),
      { texto, puntaje: 5 },
    );
    expect(elemento('#form-resena').reset).toHaveBeenCalledOnce();
  });

  it('no envía una reseña compuesta únicamente por espacios', async () => {
    const { elemento, consultar } = await iniciarPagina();
    elemento('#resena-texto').value = '   ';
    elemento('#resena-calificacion').value = '5';

    await elemento('#form-resena').escuchas.submit({ preventDefault: vi.fn() });

    expect(consultar).not.toHaveBeenCalled();
    expect(elemento('#form-resena').reset).not.toHaveBeenCalled();
    expect(elemento('#resena-feedback').className).toBe('form-feedback is-error');
  });

  it('representa como texto el marcado recibido en una reseña', async () => {
    const texto = '<strong>Café</strong>';
    const { elemento } = await iniciarPagina([{ autor: 'Cliente', texto, puntaje: 5 }]);
    const articulo = elemento('#lista-resenas').children[0];
    const parrafo = articulo.children[1];

    expect(parrafo.textContent).toBe(texto);
    expect(parrafo.children).toHaveLength(0);
  });
});
