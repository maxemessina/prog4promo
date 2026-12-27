import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ApolloServer } from '@apollo/server';
import { GraphQLError, buildSchema, isEnumType, isInputObjectType, isObjectType } from 'graphql';
import request from 'supertest';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';

import app from '../src/app';
import { formatearError } from '../src/graphql/seguridad';
import * as gestionSesion from '../src/middleware/sesion';
import { sesiones } from '../src/middleware/sesion';
import type { UsuarioSesion } from '../src/tipos';

describe('Infraestructura GraphQL', () => {
  it('CA-1: ejecuta una query nombrada por POST /graphql', async () => {
    const response = await request(app)
      .post('/graphql')
      .send({
        operationName: 'EndpointDisponible',
        query: 'query EndpointDisponible { __typename }',
        variables: {},
      });

    expect(response.status).toBe(200);
    expect(response.body.errors).toBeUndefined();
    expect(response.body.data).toEqual({ __typename: 'Query' });
  });

  it('CA-2: rechaza una mutacion por GET sin cerrar la sesion', async () => {
    const id = randomBytes(32).toString('hex');
    const ahora = Date.now();
    sesiones.set(id, {
      usuario: { id: 1, username: 'test-graphql', rol: 'cliente', nombre: null },
      creadaEn: ahora,
      expiraEn: ahora + 60_000,
      csrfToken: randomBytes(32).toString('hex'),
    });

    try {
      const probe = await request(app)
        .post('/graphql')
        .send({ operationName: 'EndpointDisponible', query: 'query EndpointDisponible { __typename }' });
      expect(probe.status).toBe(200);

      const response = await request(app)
        .get('/graphql')
        .set('Cookie', `sid=${id}`)
        .set('Apollo-Require-Preflight', 'true')
        .query({ query: 'mutation RechazoGet { logout }', operationName: 'RechazoGet' });

      expect(response.status).toBeGreaterThanOrEqual(400);
      expect(sesiones.has(id)).toBe(true);
    } finally {
      sesiones.delete(id);
    }
  });

  it('CA-9: construye el contexto de sesion por solicitud GraphQL', async () => {
    const idUno = randomBytes(32).toString('hex');
    const idDos = randomBytes(32).toString('hex');
    const idVencido = randomBytes(32).toString('hex');
    const idDesconocido = randomBytes(32).toString('hex');
    const usuarioUno: UsuarioSesion = { id: 1, username: 'contexto-uno', rol: 'cliente', nombre: null };
    const usuarioDos: UsuarioSesion = { id: 2, username: 'contexto-dos', rol: 'admin', nombre: null };
    const ahora = Date.now();

    for (const [id, usuario, expiraEn] of [
      [idUno, usuarioUno, ahora + 60_000],
      [idDos, usuarioDos, ahora + 60_000],
      [idVencido, usuarioUno, ahora - 1],
    ] as const) {
      sesiones.set(id, {
        usuario,
        creadaEn: ahora - 1_000,
        expiraEn,
        csrfToken: randomBytes(32).toString('hex'),
      });
    }

    const contextos = new Map<string, unknown>();
    const ejecutar = ApolloServer.prototype.executeHTTPGraphQLRequest;
    const espia = vi.spyOn(ApolloServer.prototype, 'executeHTTPGraphQLRequest')
      .mockImplementation(function (this: ApolloServer, parametros) {
        return ejecutar.call(this, {
          ...parametros,
          context: async () => {
            const contexto = await parametros.context();
            const cookie = parametros.httpGraphQLRequest.headers.get('cookie') || 'sin-cookie';
            contextos.set(cookie, contexto);
            return contexto;
          },
        });
      });

    try {
      const solicitud = (id?: string) => {
        const peticion = request(app)
          .post('/graphql')
          .send({ operationName: 'ContextoPorSolicitud', query: 'query ContextoPorSolicitud { __typename }' });
        return id ? peticion.set('Cookie', `sid=${id}`) : peticion;
      };
      const respuestas = await Promise.all([
        solicitud(idUno),
        solicitud(idDos),
        solicitud(),
        solicitud(idVencido),
        solicitud(idDesconocido),
      ]);

      for (const respuesta of respuestas) {
        expect(respuesta.status).toBe(200);
        expect(respuesta.body.errors).toBeUndefined();
        expect(respuesta.body.data).toEqual({ __typename: 'Query' });
      }

      expect(contextos.size).toBe(5);
      expect(contextos.get(`sid=${idUno}`)).toMatchObject({ sesion: { usuario: usuarioUno } });
      expect(contextos.get(`sid=${idDos}`)).toMatchObject({ sesion: { usuario: usuarioDos } });
      expect(contextos.get('sin-cookie')).toMatchObject({ sesion: null });
      expect(contextos.get(`sid=${idVencido}`)).toMatchObject({ sesion: null });
      expect(contextos.get(`sid=${idDesconocido}`)).toMatchObject({ sesion: null });
      expect(sesiones.has(idVencido)).toBe(false);
    } finally {
      espia.mockRestore();
      sesiones.delete(idUno);
      sesiones.delete(idDos);
      sesiones.delete(idVencido);
    }
  });

  it('CA-5: oculta los detalles de una excepcion interna en la respuesta GraphQL', async () => {
    const errorInterno = new Error('SELECT secreto FROM usuarios WHERE clave = dato-privado');
    errorInterno.stack = 'Error interno\n    at archivo-interno.ts:42';
    const espia = vi.spyOn(gestionSesion, 'obtenerSesion').mockImplementation(() => {
      throw errorInterno;
    });

    try {
      const response = await request(app)
        .post('/graphql')
        .send({ operationName: 'ErrorDeContexto', query: 'query ErrorDeContexto { __typename }' });

      expect(response.status).toBe(500);
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('INTERNAL_SERVER_ERROR');
      expect(response.body.errors[0].message).toMatch(/error interno/i);
      const respuestaPublica = JSON.stringify(response.body);
      expect(respuestaPublica).not.toContain('SELECT');
      expect(respuestaPublica).not.toContain('dato-privado');
      expect(respuestaPublica).not.toContain('archivo-interno.ts');
    } finally {
      espia.mockRestore();
    }
  });

  it('CA-5: no confia en el codigo publico de una excepcion interna', async () => {
    const errorInterno = Object.assign(new Error('Detalle interno de prueba'), {
      extensions: { code: 'FORBIDDEN', detalle: 'dato-interno-de-prueba' },
    });
    const espia = vi.spyOn(gestionSesion, 'obtenerSesion').mockImplementation(() => {
      throw errorInterno;
    });

    try {
      const response = await request(app)
        .post('/graphql')
        .send({ operationName: 'ErrorDeContexto', query: 'query ErrorDeContexto { __typename }' });

      expect(response.status).toBe(500);
      expect(response.body.errors).toHaveLength(1);
      expect(response.body.errors[0].extensions.code).toBe('INTERNAL_SERVER_ERROR');
      expect(response.body.errors[0].message).toMatch(/error interno/i);
      expect(JSON.stringify(response.body)).not.toContain('dato-interno-de-prueba');
      expect(JSON.stringify(response.body)).not.toContain('Detalle interno de prueba');
    } finally {
      espia.mockRestore();
    }
  });

  it('CA-5: distingue errores esperados de excepciones internas en resolvers', async () => {
    const server = new ApolloServer({
      typeDefs: 'type Query { esperado: String, interno: String }',
      resolvers: {
        Query: {
          esperado: () => {
            throw new GraphQLError('Acceso denegado', { extensions: { code: 'FORBIDDEN' } });
          },
          interno: () => {
            throw Object.assign(new Error('Detalle interno de prueba'), {
              extensions: { code: 'FORBIDDEN', detalle: 'dato-interno-de-prueba' },
            });
          },
        },
      },
      formatError: formatearError,
      includeStacktraceInErrorResponses: false,
    });

    try {
      const { body } = await server.executeOperation({ query: '{ esperado interno }' });
      if (body.kind !== 'single') throw new Error('Se esperaba una respuesta unica');
      const errores = body.singleResult.errors;
      expect(errores).toHaveLength(2);
      expect(errores?.[0]).toMatchObject({
        message: 'Acceso denegado',
        path: ['esperado'],
        extensions: { code: 'FORBIDDEN' },
      });
      expect(errores?.[1]).toMatchObject({
        message: expect.stringMatching(/error interno/i),
        path: ['interno'],
        extensions: { code: 'INTERNAL_SERVER_ERROR' },
      });
      expect(JSON.stringify(errores?.[1])).not.toContain('dato-interno-de-prueba');
      expect(JSON.stringify(errores?.[1])).not.toContain('Detalle interno de prueba');
    } finally {
      await server.stop();
    }
  });

  it.each([
    {
      caso: 'sintaxis invalida',
      query: 'query Invalida {',
      variables: {},
    },
    {
      caso: 'campo inexistente',
      query: 'query Invalida { campoInexistente }',
      variables: {},
    },
    {
      caso: 'variable con tipo invalido',
      query: 'query Invalida($id: ID!) { producto(id: $id) { id } }',
      variables: { id: {} },
    },
  ])('CA-4: devuelve BAD_USER_INPUT en castellano ante $caso', async ({ query, variables }) => {
    const response = await request(app)
      .post('/graphql')
      .send({ operationName: 'Invalida', query, variables });

    expect([200, 400]).toContain(response.status);
    expect(response.body.errors).toHaveLength(1);
    expect(response.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(response.body.errors[0].message).toMatch(/entrada|consulta|valor|dato/i);
    expect(response.body.errors[0].extensions.stacktrace).toBeUndefined();
  });

  it('CA-8: el SDL contiene el contrato aprobado con sus tipos y nulabilidad', () => {
    const schemaPath = path.resolve('src', 'graphql', 'schema.graphql');
    const specPath = path.resolve(
      'openspec', 'changes', 'especificar-migracion-graphql',
      'specs', '01-endpoint', 'spec.md',
    );
    const spec = readFileSync(specPath, 'utf8');
    const reference = spec.match(/```graphql\s*([\s\S]*?)```/);

    if (!reference) throw new Error('La spec aprobada no contiene el SDL de referencia');
    expect(existsSync(schemaPath), 'El SDL de la API todavia no existe').toBe(true);

    const expected = buildSchema(reference[1]);
    const actual = buildSchema(readFileSync(schemaPath, 'utf8'));

    for (const [name, expectedType] of Object.entries(expected.getTypeMap())) {
      if (name.startsWith('__')) continue;
      const actualType = actual.getType(name);

      if (isEnumType(expectedType)) {
        if (!isEnumType(actualType)) throw new Error(`Falta el enum ${name}`);
        const values = actualType.getValues().map((value) => value.name);
        expect(values).toEqual(expect.arrayContaining(expectedType.getValues().map((value) => value.name)));
      } else if (isInputObjectType(expectedType)) {
        if (!isInputObjectType(actualType)) throw new Error(`Falta el input ${name}`);
        for (const [fieldName, field] of Object.entries(expectedType.getFields())) {
          const actualField = actualType.getFields()[fieldName];
          expect(actualField?.type.toString(), `${name}.${fieldName}`).toBe(field.type.toString());
          expect(actualField?.defaultValue, `${name}.${fieldName} default`).toEqual(field.defaultValue);
        }
      } else if (isObjectType(expectedType)) {
        if (!isObjectType(actualType)) throw new Error(`Falta el tipo ${name}`);
        for (const [fieldName, field] of Object.entries(expectedType.getFields())) {
          const actualField = actualType.getFields()[fieldName];
          expect(actualField?.type.toString(), `${name}.${fieldName}`).toBe(field.type.toString());
          for (const arg of field.args) {
            const actualArg = actualField?.args.find((candidate) => candidate.name === arg.name);
            expect(actualArg?.type.toString(), `${name}.${fieldName}(${arg.name})`).toBe(arg.type.toString());
            expect(actualArg?.defaultValue, `${name}.${fieldName}(${arg.name}) default`).toEqual(arg.defaultValue);
          }
        }
      }
    }
  });

  it('CA-7: regenera tipos de resolvers desde el SDL y verifica TypeScript estricto', () => {
    const root = process.cwd();
    const temporal = mkdtempSync(path.join(os.tmpdir(), 'graphql-codegen-'));
    const dependencias = path.join(temporal, 'node_modules');

    try {
      for (const directorio of ['src', 'tests', 'scripts', 'frontend']) {
        cpSync(path.join(root, directorio), path.join(temporal, directorio), { recursive: true });
      }
      for (const archivo of ['package.json', 'tsconfig.json', 'codegen.ts', 'codegen.yml', 'codegen.yaml', 'codegen.json']) {
        const origen = path.join(root, archivo);
        if (existsSync(origen)) cpSync(origen, path.join(temporal, archivo));
      }
      symlinkSync(path.join(root, 'node_modules'), dependencias, 'junction');

      const generado = path.join(temporal, 'src', 'graphql', 'generated', 'resolvers-types.ts');
      rmSync(generado, { force: true });

      const ejecutar = (comando: 'codegen' | 'typecheck'): void => {
        const resultado = spawnSync(`npm run ${comando}`, {
          cwd: temporal,
          encoding: 'utf8',
          shell: true,
          timeout: 60_000,
        });
        expect(resultado.error, `No se pudo ejecutar npm run ${comando}`).toBeUndefined();
        expect(resultado.status, `${resultado.stdout}\n${resultado.stderr}`).toBe(0);
      };

      ejecutar('codegen');
      expect(existsSync(generado), 'No se generaron los tipos de resolvers').toBe(true);

      appendFileSync(
        path.join(temporal, 'src', 'graphql', 'schema.graphql'),
        '\nextend type Query { _pruebaCodegen: String! }\n',
      );
      ejecutar('codegen');

      writeFileSync(path.join(temporal, 'tests', 'resolver-codegen-fixture.ts'), `
import type { Resolvers } from '../src/graphql/generated/resolvers-types';

export const resolvers: Resolvers = {
  Query: {
    _pruebaCodegen: () => 'ok',
    producto: (_parent, args) => {
      const id: string | number = args.id;
      // @ts-expect-error El argumento no existe en el SDL.
      args.noExiste;
      void id;
      return null;
    },
    // @ts-expect-error La operacion no existe en el SDL.
    operacionInexistente: () => 'error',
  },
  Mutation: { logout: () => true },
};
`);
      ejecutar('typecheck');
    } finally {
      if (existsSync(dependencias)) unlinkSync(dependencias);
      rmSync(temporal, { recursive: true, force: true });
    }
  }, 120_000);

  it('CA-7: los tipos de resolvers regenerados no contienen any explicitos', () => {
    const root = process.cwd();
    const temporal = mkdtempSync(path.join(os.tmpdir(), 'graphql-sin-any-'));
    const dependencias = path.join(temporal, 'node_modules');

    try {
      mkdirSync(path.join(temporal, 'src', 'graphql'), { recursive: true });
      cpSync(path.join(root, 'package.json'), path.join(temporal, 'package.json'));
      cpSync(path.join(root, 'tsconfig.json'), path.join(temporal, 'tsconfig.json'));
      cpSync(path.join(root, 'codegen.yml'), path.join(temporal, 'codegen.yml'));
      cpSync(path.join(root, 'scripts'), path.join(temporal, 'scripts'), { recursive: true });
      cpSync(
        path.join(root, 'src', 'graphql', 'schema.graphql'),
        path.join(temporal, 'src', 'graphql', 'schema.graphql'),
      );
      symlinkSync(path.join(root, 'node_modules'), dependencias, 'junction');

      const resultado = spawnSync('npm run codegen', {
        cwd: temporal,
        encoding: 'utf8',
        shell: true,
        timeout: 60_000,
      });
      expect(resultado.error, 'No se pudo ejecutar npm run codegen').toBeUndefined();
      expect(resultado.status, `${resultado.stdout}\n${resultado.stderr}`).toBe(0);

      const generado = path.join(temporal, 'src', 'graphql', 'generated', 'resolvers-types.ts');
      const fuente = ts.createSourceFile(generado, readFileSync(generado, 'utf8'), ts.ScriptTarget.Latest, true);
      const lineas: number[] = [];
      const revisar = (nodo: ts.Node): void => {
        if (nodo.kind === ts.SyntaxKind.AnyKeyword) {
          lineas.push(fuente.getLineAndCharacterOfPosition(nodo.getStart(fuente)).line + 1);
        }
        ts.forEachChild(nodo, revisar);
      };
      revisar(fuente);

      expect(lineas, 'Los tipos regenerados no deben contener any').toEqual([]);
    } finally {
      if (existsSync(dependencias)) unlinkSync(dependencias);
      rmSync(temporal, { recursive: true, force: true });
    }
  }, 120_000);
});
