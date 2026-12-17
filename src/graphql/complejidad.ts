import type { ApolloServerPlugin } from '@apollo/server';
import { GraphQLError } from 'graphql/error/GraphQLError.js';
import { getArgumentValues, getVariableValues } from 'graphql/execution/values.js';
import { Kind, type FragmentDefinitionNode, type SelectionSetNode } from 'graphql';
import {
  getNamedType,
  getNullableType,
  isCompositeType,
  isInterfaceType,
  isListType,
  isObjectType,
  type GraphQLCompositeType,
} from 'graphql/type/definition.js';
import { SchemaMetaFieldDef, TypeMetaFieldDef, TypeNameMetaFieldDef } from 'graphql/type/introspection.js';
import { z } from 'zod';

const presupuesto = 5000;
const limiteLista = z.number().int().min(1).max(100);

interface Marco {
  seleccion: SelectionSetNode;
  tipo: GraphQLCompositeType;
  indice: number;
  costo: number;
  multiplicador: number;
  fragmento?: string;
}

export const limitarComplejidad: ApolloServerPlugin = {
  async requestDidStart() {
    return {
      async didResolveOperation({ operation, schema, document, request }) {
        if (!operation) return;
        const variables = getVariableValues(schema, operation.variableDefinitions ?? [], request.variables ?? {});
        if (variables.errors) return;

        const raiz = operation.operation === 'query' ? schema.getQueryType()
          : operation.operation === 'mutation' ? schema.getMutationType()
            : schema.getSubscriptionType();
        if (!raiz) throw new Error('No existe el tipo raiz de la operacion GraphQL');

        const fragmentos = new Map<string, FragmentDefinitionNode>();
        for (const definicion of document.definitions) {
          if (definicion.kind === Kind.FRAGMENT_DEFINITION) fragmentos.set(definicion.name.value, definicion);
        }

        const costosFragmentos = new Map<string, number>();
        const marcos: Marco[] = [{
          seleccion: operation.selectionSet, tipo: raiz, indice: 0, costo: 0, multiplicador: 1,
        }];

        while (marcos.length > 0) {
          const marco = marcos[marcos.length - 1];
          const seleccion = marco.seleccion.selections[marco.indice++];
          if (!seleccion || marco.costo > presupuesto) {
            marcos.pop();
            if (marco.fragmento) costosFragmentos.set(marco.fragmento, marco.costo);
            if (marcos.length === 0) {
              if (marco.costo > presupuesto) {
                throw new GraphQLError('La operacion supera el presupuesto de complejidad', {
                  extensions: { code: 'TOO_MANY_REQUESTS' },
                });
              }
              break;
            }
            marcos[marcos.length - 1].costo += marco.costo * marco.multiplicador;
            continue;
          }

          if (seleccion.kind === Kind.FIELD) {
            const nombre = seleccion.name.value;
            const campo = nombre === '__typename' ? TypeNameMetaFieldDef
              : nombre === '__schema' ? SchemaMetaFieldDef
                : nombre === '__type' ? TypeMetaFieldDef
                  : (isObjectType(marco.tipo) || isInterfaceType(marco.tipo))
                    ? marco.tipo.getFields()[nombre] : undefined;
            if (!campo) throw new Error('Campo GraphQL no encontrado al calcular complejidad');
            marco.costo += 1;
            if (!seleccion.selectionSet) continue;

            const tipo = getNamedType(campo.type);
            if (!isCompositeType(tipo)) throw new Error('Tipo GraphQL invalido al calcular complejidad');
            let multiplicador = 1;
            if (isListType(getNullableType(campo.type))) {
              if (marco.tipo.name === 'Pedido' && nombre === 'items') {
                multiplicador = 20;
              } else if (campo.args.some((argumento) => argumento.name === 'limit')) {
                const limite = limiteLista.safeParse(getArgumentValues(campo, seleccion, variables.coerced).limit);
                if (!limite.success) {
                  throw new GraphQLError('El limite de lista debe estar entre 1 y 100', {
                    extensions: { code: 'BAD_USER_INPUT' },
                  });
                }
                multiplicador = limite.data;
              } else {
                multiplicador = 100;
              }
            }
            marcos.push({ seleccion: seleccion.selectionSet, tipo, indice: 0, costo: 0, multiplicador });
          } else if (seleccion.kind === Kind.INLINE_FRAGMENT) {
            const tipo = seleccion.typeCondition ? schema.getType(seleccion.typeCondition.name.value) : marco.tipo;
            if (!tipo || !isCompositeType(tipo)) throw new Error('Tipo de fragmento GraphQL invalido');
            marcos.push({ seleccion: seleccion.selectionSet, tipo, indice: 0, costo: 0, multiplicador: 1 });
          } else {
            const nombre = seleccion.name.value;
            const costo = costosFragmentos.get(nombre);
            if (costo !== undefined) {
              marco.costo += costo;
              continue;
            }
            const fragmento = fragmentos.get(nombre);
            if (!fragmento) throw new Error('Fragmento GraphQL no encontrado');
            const tipo = schema.getType(fragmento.typeCondition.name.value);
            if (!tipo || !isCompositeType(tipo)) throw new Error('Tipo de fragmento GraphQL invalido');
            marcos.push({ seleccion: fragmento.selectionSet, tipo, indice: 0, costo: 0, multiplicador: 1, fragmento: nombre });
          }
        }
      },
    };
  },
};
