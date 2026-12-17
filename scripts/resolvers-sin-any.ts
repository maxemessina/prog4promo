import { plugin as generarResolvers } from '@graphql-codegen/typescript-resolvers';
import ts from 'typescript';

const declaracionesAdmitidas = new Set(['SubscriptionResolverObject', 'SubscriptionResolver']);

export const plugin: typeof generarResolvers = async (...argumentos) => {
  const resultado = await generarResolvers(...argumentos);
  const fuente = ts.createSourceFile('resolvers.ts', resultado.content, ts.ScriptTarget.Latest, true);
  const posiciones: number[] = [];

  for (const declaracion of fuente.statements) {
    const nombre = (ts.isInterfaceDeclaration(declaracion) || ts.isTypeAliasDeclaration(declaracion))
      ? declaracion.name.text
      : '';
    const revisar = (nodo: ts.Node): void => {
      if (nodo.kind === ts.SyntaxKind.AnyKeyword) {
        if (!declaracionesAdmitidas.has(nombre)) {
          throw new Error(`El generador produjo un any inesperado en ${nombre || 'una declaracion desconocida'}`);
        }
        posiciones.push(nodo.getStart(fuente));
      }
      ts.forEachChild(nodo, revisar);
    };
    revisar(declaracion);
  }

  let contenido = resultado.content;
  for (const posicion of posiciones.reverse()) {
    contenido = `${contenido.slice(0, posicion)}unknown${contenido.slice(posicion + 3)}`;
  }

  return { ...resultado, content: contenido };
};
