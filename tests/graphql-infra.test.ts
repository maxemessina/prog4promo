import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { buildSchema, isEnumType, isInputObjectType, isObjectType } from 'graphql';
import request from 'supertest';
import { describe, expect, it } from 'vitest';

import app from '../src/app';
import { sesiones } from '../src/middleware/sesion';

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
});
