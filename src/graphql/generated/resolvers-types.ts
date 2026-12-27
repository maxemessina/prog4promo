import type { GraphQLResolveInfo } from 'graphql';
import type { ContextoGraphql } from '../contexto';
export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type MakeOptional<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]?: Maybe<T[SubKey]> };
export type MakeMaybe<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]: Maybe<T[SubKey]> };
export type MakeEmpty<T extends { [key: string]: unknown }, K extends keyof T> = { [_ in K]?: never };
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type RequireFields<T, K extends keyof T> = Omit<T, K> & { [P in K]-?: NonNullable<T[P]> };
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
};

export type CantidadPorTipoAdmin = {
  __typename?: 'CantidadPorTipoAdmin';
  tipo: TipoProducto;
  unidades: Scalars['String']['output'];
};

export type DatosProductoAdminInput = {
  descripcion: Scalars['String']['input'];
  gramosCafe?: InputMaybe<Scalars['Int']['input']>;
  nombre: Scalars['String']['input'];
  precioBase: Scalars['String']['input'];
  precioPorGramo: Scalars['String']['input'];
  tamanio?: InputMaybe<Scalars['String']['input']>;
  tipo: TipoProducto;
  variedad?: InputMaybe<Scalars['String']['input']>;
};

export type DiagnosticoAdmin = {
  __typename?: 'DiagnosticoAdmin';
  mensaje: Scalars['String']['output'];
  version: Scalars['String']['output'];
};

export enum EstadoPedido {
  Cancelado = 'CANCELADO',
  Entregado = 'ENTREGADO',
  EnPreparacion = 'EN_PREPARACION',
  Listo = 'LISTO',
  Pendiente = 'PENDIENTE'
}

export type FiltroProductos = {
  origen?: InputMaybe<Scalars['String']['input']>;
  precioMax?: InputMaybe<Scalars['Int']['input']>;
  texto?: InputMaybe<Scalars['String']['input']>;
  tipo?: InputMaybe<TipoProducto>;
};

export type ItemPedido = {
  __typename?: 'ItemPedido';
  cantidad: Scalars['Int']['output'];
  producto: Producto;
  subtotal: Scalars['Int']['output'];
};

export type ItemPedidoInput = {
  cantidad: Scalars['Int']['input'];
  productoId: Scalars['ID']['input'];
};

export type Mesa = {
  __typename?: 'Mesa';
  id: Scalars['ID']['output'];
  numero: Scalars['Int']['output'];
  pedidos: Array<Pedido>;
};


export type MesaPedidosArgs = {
  estado?: InputMaybe<EstadoPedido>;
  limit?: InputMaybe<Scalars['Int']['input']>;
};

export type Mutation = {
  __typename?: 'Mutation';
  actualizarProductoAdmin: ProductoAdministrable;
  cambiarEstadoPedido: Pedido;
  cambiarMiContrasena: Scalars['Boolean']['output'];
  cambiarRol: Usuario;
  crearPedido: Pedido;
  crearProductoAdmin: ProductoAdministrable;
  crearResena: Resena;
  desactivarProductoAdmin: Scalars['Boolean']['output'];
  login: Usuario;
  logout: Scalars['Boolean']['output'];
  probarConexion: Scalars['Boolean']['output'];
};


export type MutationActualizarProductoAdminArgs = {
  id: Scalars['ID']['input'];
  input: DatosProductoAdminInput;
};


export type MutationCambiarEstadoPedidoArgs = {
  estado: EstadoPedido;
  id: Scalars['ID']['input'];
};


export type MutationCambiarMiContrasenaArgs = {
  nueva: Scalars['String']['input'];
};


export type MutationCambiarRolArgs = {
  rol: Rol;
  usuarioId: Scalars['ID']['input'];
};


export type MutationCrearPedidoArgs = {
  input: NuevoPedidoInput;
};


export type MutationCrearProductoAdminArgs = {
  input: DatosProductoAdminInput;
};


export type MutationCrearResenaArgs = {
  puntaje: Scalars['Int']['input'];
  texto: Scalars['String']['input'];
};


export type MutationDesactivarProductoAdminArgs = {
  id: Scalars['ID']['input'];
};


export type MutationLoginArgs = {
  contrasena: Scalars['String']['input'];
  usuario: Scalars['String']['input'];
};


export type MutationProbarConexionArgs = {
  host: Scalars['String']['input'];
};

export type NuevoPedidoInput = {
  items: Array<ItemPedidoInput>;
  mesaId?: InputMaybe<Scalars['Int']['input']>;
};

export type Pedido = {
  __typename?: 'Pedido';
  creadoEn: Scalars['String']['output'];
  estado: EstadoPedido;
  id: Scalars['ID']['output'];
  items: Array<ItemPedido>;
  mesa?: Maybe<Mesa>;
  total: Scalars['Int']['output'];
};

export type Producto = {
  __typename?: 'Producto';
  gramosCafe?: Maybe<Scalars['Int']['output']>;
  id: Scalars['ID']['output'];
  nombre: Scalars['String']['output'];
  precio: Scalars['Int']['output'];
  tamanio?: Maybe<Scalars['String']['output']>;
  tipo: TipoProducto;
  variedad?: Maybe<Variedad>;
};

export type ProductoAdministrable = {
  __typename?: 'ProductoAdministrable';
  descripcion: Scalars['String']['output'];
  gramosCafe?: Maybe<Scalars['Int']['output']>;
  id: Scalars['ID']['output'];
  nombre: Scalars['String']['output'];
  precio: Scalars['Int']['output'];
  precioBase: Scalars['String']['output'];
  precioPorGramo: Scalars['String']['output'];
  tamanio?: Maybe<Scalars['String']['output']>;
  tipo: TipoProducto;
  variedad?: Maybe<Scalars['String']['output']>;
};

export type ProductoMasVendidoAdmin = {
  __typename?: 'ProductoMasVendidoAdmin';
  id: Scalars['ID']['output'];
  nombre: Scalars['String']['output'];
  tipo: TipoProducto;
  unidades: Scalars['String']['output'];
};

export type Query = {
  __typename?: 'Query';
  colaBarra: Array<Pedido>;
  diagnosticoAdmin: DiagnosticoAdmin;
  pedido?: Maybe<Pedido>;
  pedidos: Array<Pedido>;
  producto?: Maybe<Producto>;
  productos: Array<Producto>;
  productosAdmin: Array<ProductoAdministrable>;
  reportePorOrigen: Array<ReporteOrigen>;
  resenas: Array<Resena>;
  resumenVentasAdmin: ResumenVentasAdmin;
  tokenCsrf: Scalars['String']['output'];
  usuarios: Array<Usuario>;
  ventasVariedadAdmin: Array<VentaVariedadAdmin>;
  yo?: Maybe<Usuario>;
};


export type QueryColaBarraArgs = {
  limit?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryPedidoArgs = {
  id: Scalars['ID']['input'];
};


export type QueryPedidosArgs = {
  estado?: InputMaybe<EstadoPedido>;
  limit?: InputMaybe<Scalars['Int']['input']>;
  mesaId?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryProductoArgs = {
  id: Scalars['ID']['input'];
};


export type QueryProductosArgs = {
  filtro?: InputMaybe<FiltroProductos>;
  limit?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryProductosAdminArgs = {
  despuesId?: InputMaybe<Scalars['ID']['input']>;
  limit?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryReportePorOrigenArgs = {
  desde?: InputMaybe<Scalars['String']['input']>;
  hasta?: InputMaybe<Scalars['String']['input']>;
  limit?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryResenasArgs = {
  limit?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryUsuariosArgs = {
  limit?: InputMaybe<Scalars['Int']['input']>;
};


export type QueryVentasVariedadAdminArgs = {
  despuesProductoId?: InputMaybe<Scalars['ID']['input']>;
  limit?: InputMaybe<Scalars['Int']['input']>;
  variedad: Scalars['String']['input'];
};

export type ReporteOrigen = {
  __typename?: 'ReporteOrigen';
  facturado: Scalars['Int']['output'];
  origen: Scalars['String']['output'];
  unidades: Scalars['Int']['output'];
};

export type Resena = {
  __typename?: 'Resena';
  autor: Scalars['String']['output'];
  creadaEn: Scalars['String']['output'];
  id: Scalars['ID']['output'];
  puntaje: Scalars['Int']['output'];
  texto: Scalars['String']['output'];
};

export type ResumenVentasAdmin = {
  __typename?: 'ResumenVentasAdmin';
  cantidadPorTipo: Array<CantidadPorTipoAdmin>;
  facturado: Scalars['String']['output'];
  masVendido?: Maybe<ProductoMasVendidoAdmin>;
  pedidos: Scalars['String']['output'];
  ticketPromedio: Scalars['String']['output'];
};

export enum Rol {
  Admin = 'ADMIN',
  Barista = 'BARISTA',
  Cliente = 'CLIENTE',
  Mozo = 'MOZO'
}

export enum TipoProducto {
  Expreso = 'EXPRESO',
  Filtrado = 'FILTRADO',
  Pasteleria = 'PASTELERIA'
}

export type Usuario = {
  __typename?: 'Usuario';
  id: Scalars['ID']['output'];
  rol: Rol;
  usuario: Scalars['String']['output'];
};

export type Variedad = {
  __typename?: 'Variedad';
  descripcion: Scalars['String']['output'];
  nombre: Scalars['String']['output'];
};

export type VentaVariedadAdmin = {
  __typename?: 'VentaVariedadAdmin';
  nombre: Scalars['String']['output'];
  productoId: Scalars['ID']['output'];
  total: Scalars['String']['output'];
  unidades: Scalars['String']['output'];
  variedad: Scalars['String']['output'];
};



export type ResolverTypeWrapper<T> = Promise<T> | T;


export type ResolverWithResolve<TResult, TParent, TContext, TArgs> = {
  resolve: ResolverFn<TResult, TParent, TContext, TArgs>;
};
export type Resolver<TResult, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = ResolverFn<TResult, TParent, TContext, TArgs> | ResolverWithResolve<TResult, TParent, TContext, TArgs>;

export type ResolverFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => Promise<TResult> | TResult;

export type SubscriptionSubscribeFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => AsyncIterable<TResult> | Promise<AsyncIterable<TResult>>;

export type SubscriptionResolveFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;

export interface SubscriptionSubscriberObject<TResult, TKey extends string, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<{ [key in TKey]: TResult }, TParent, TContext, TArgs>;
  resolve?: SubscriptionResolveFn<TResult, { [key in TKey]: TResult }, TContext, TArgs>;
}

export interface SubscriptionResolverObject<TResult, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<unknown, TParent, TContext, TArgs>;
  resolve: SubscriptionResolveFn<TResult, unknown, TContext, TArgs>;
}

export type SubscriptionObject<TResult, TKey extends string, TParent, TContext, TArgs> =
  | SubscriptionSubscriberObject<TResult, TKey, TParent, TContext, TArgs>
  | SubscriptionResolverObject<TResult, TParent, TContext, TArgs>;

export type SubscriptionResolver<TResult, TKey extends string, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> =
  | ((...args: unknown[]) => SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>)
  | SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>;

export type TypeResolveFn<TTypes, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (
  parent: TParent,
  context: TContext,
  info: GraphQLResolveInfo
) => Maybe<TTypes> | Promise<Maybe<TTypes>>;

export type IsTypeOfResolverFn<T = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (obj: T, context: TContext, info: GraphQLResolveInfo) => boolean | Promise<boolean>;

export type NextResolverFn<T> = () => Promise<T>;

export type DirectiveResolverFn<TResult = Record<PropertyKey, never>, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = (
  next: NextResolverFn<TResult>,
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;





/** Mapping between all available schema types and the resolvers types */
export type ResolversTypes = {
  Boolean: ResolverTypeWrapper<Scalars['Boolean']['output']>;
  CantidadPorTipoAdmin: ResolverTypeWrapper<CantidadPorTipoAdmin>;
  DatosProductoAdminInput: DatosProductoAdminInput;
  DiagnosticoAdmin: ResolverTypeWrapper<DiagnosticoAdmin>;
  EstadoPedido: EstadoPedido;
  FiltroProductos: FiltroProductos;
  ID: ResolverTypeWrapper<Scalars['ID']['output']>;
  Int: ResolverTypeWrapper<Scalars['Int']['output']>;
  ItemPedido: ResolverTypeWrapper<ItemPedido>;
  ItemPedidoInput: ItemPedidoInput;
  Mesa: ResolverTypeWrapper<Mesa>;
  Mutation: ResolverTypeWrapper<Record<PropertyKey, never>>;
  NuevoPedidoInput: NuevoPedidoInput;
  Pedido: ResolverTypeWrapper<Pedido>;
  Producto: ResolverTypeWrapper<Producto>;
  ProductoAdministrable: ResolverTypeWrapper<ProductoAdministrable>;
  ProductoMasVendidoAdmin: ResolverTypeWrapper<ProductoMasVendidoAdmin>;
  Query: ResolverTypeWrapper<Record<PropertyKey, never>>;
  ReporteOrigen: ResolverTypeWrapper<ReporteOrigen>;
  Resena: ResolverTypeWrapper<Resena>;
  ResumenVentasAdmin: ResolverTypeWrapper<ResumenVentasAdmin>;
  Rol: Rol;
  String: ResolverTypeWrapper<Scalars['String']['output']>;
  TipoProducto: TipoProducto;
  Usuario: ResolverTypeWrapper<Usuario>;
  Variedad: ResolverTypeWrapper<Variedad>;
  VentaVariedadAdmin: ResolverTypeWrapper<VentaVariedadAdmin>;
};

/** Mapping between all available schema types and the resolvers parents */
export type ResolversParentTypes = {
  Boolean: Scalars['Boolean']['output'];
  CantidadPorTipoAdmin: CantidadPorTipoAdmin;
  DatosProductoAdminInput: DatosProductoAdminInput;
  DiagnosticoAdmin: DiagnosticoAdmin;
  FiltroProductos: FiltroProductos;
  ID: Scalars['ID']['output'];
  Int: Scalars['Int']['output'];
  ItemPedido: ItemPedido;
  ItemPedidoInput: ItemPedidoInput;
  Mesa: Mesa;
  Mutation: Record<PropertyKey, never>;
  NuevoPedidoInput: NuevoPedidoInput;
  Pedido: Pedido;
  Producto: Producto;
  ProductoAdministrable: ProductoAdministrable;
  ProductoMasVendidoAdmin: ProductoMasVendidoAdmin;
  Query: Record<PropertyKey, never>;
  ReporteOrigen: ReporteOrigen;
  Resena: Resena;
  ResumenVentasAdmin: ResumenVentasAdmin;
  String: Scalars['String']['output'];
  Usuario: Usuario;
  Variedad: Variedad;
  VentaVariedadAdmin: VentaVariedadAdmin;
};

export type CantidadPorTipoAdminResolvers<ContextType = ContextoGraphql, ParentType extends ResolversParentTypes['CantidadPorTipoAdmin'] = ResolversParentTypes['CantidadPorTipoAdmin']> = {
  tipo?: Resolver<ResolversTypes['TipoProducto'], ParentType, ContextType>;
  unidades?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type DiagnosticoAdminResolvers<ContextType = ContextoGraphql, ParentType extends ResolversParentTypes['DiagnosticoAdmin'] = ResolversParentTypes['DiagnosticoAdmin']> = {
  mensaje?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  version?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type ItemPedidoResolvers<ContextType = ContextoGraphql, ParentType extends ResolversParentTypes['ItemPedido'] = ResolversParentTypes['ItemPedido']> = {
  cantidad?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  producto?: Resolver<ResolversTypes['Producto'], ParentType, ContextType>;
  subtotal?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
};

export type MesaResolvers<ContextType = ContextoGraphql, ParentType extends ResolversParentTypes['Mesa'] = ResolversParentTypes['Mesa']> = {
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  numero?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  pedidos?: Resolver<Array<ResolversTypes['Pedido']>, ParentType, ContextType, RequireFields<MesaPedidosArgs, 'limit'>>;
};

export type MutationResolvers<ContextType = ContextoGraphql, ParentType extends ResolversParentTypes['Mutation'] = ResolversParentTypes['Mutation']> = {
  actualizarProductoAdmin?: Resolver<ResolversTypes['ProductoAdministrable'], ParentType, ContextType, RequireFields<MutationActualizarProductoAdminArgs, 'id' | 'input'>>;
  cambiarEstadoPedido?: Resolver<ResolversTypes['Pedido'], ParentType, ContextType, RequireFields<MutationCambiarEstadoPedidoArgs, 'estado' | 'id'>>;
  cambiarMiContrasena?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationCambiarMiContrasenaArgs, 'nueva'>>;
  cambiarRol?: Resolver<ResolversTypes['Usuario'], ParentType, ContextType, RequireFields<MutationCambiarRolArgs, 'rol' | 'usuarioId'>>;
  crearPedido?: Resolver<ResolversTypes['Pedido'], ParentType, ContextType, RequireFields<MutationCrearPedidoArgs, 'input'>>;
  crearProductoAdmin?: Resolver<ResolversTypes['ProductoAdministrable'], ParentType, ContextType, RequireFields<MutationCrearProductoAdminArgs, 'input'>>;
  crearResena?: Resolver<ResolversTypes['Resena'], ParentType, ContextType, RequireFields<MutationCrearResenaArgs, 'puntaje' | 'texto'>>;
  desactivarProductoAdmin?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationDesactivarProductoAdminArgs, 'id'>>;
  login?: Resolver<ResolversTypes['Usuario'], ParentType, ContextType, RequireFields<MutationLoginArgs, 'contrasena' | 'usuario'>>;
  logout?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  probarConexion?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationProbarConexionArgs, 'host'>>;
};

export type PedidoResolvers<ContextType = ContextoGraphql, ParentType extends ResolversParentTypes['Pedido'] = ResolversParentTypes['Pedido']> = {
  creadoEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  estado?: Resolver<ResolversTypes['EstadoPedido'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  items?: Resolver<Array<ResolversTypes['ItemPedido']>, ParentType, ContextType>;
  mesa?: Resolver<Maybe<ResolversTypes['Mesa']>, ParentType, ContextType>;
  total?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
};

export type ProductoResolvers<ContextType = ContextoGraphql, ParentType extends ResolversParentTypes['Producto'] = ResolversParentTypes['Producto']> = {
  gramosCafe?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  nombre?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  precio?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  tamanio?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  tipo?: Resolver<ResolversTypes['TipoProducto'], ParentType, ContextType>;
  variedad?: Resolver<Maybe<ResolversTypes['Variedad']>, ParentType, ContextType>;
};

export type ProductoAdministrableResolvers<ContextType = ContextoGraphql, ParentType extends ResolversParentTypes['ProductoAdministrable'] = ResolversParentTypes['ProductoAdministrable']> = {
  descripcion?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  gramosCafe?: Resolver<Maybe<ResolversTypes['Int']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  nombre?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  precio?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  precioBase?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  precioPorGramo?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  tamanio?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  tipo?: Resolver<ResolversTypes['TipoProducto'], ParentType, ContextType>;
  variedad?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
};

export type ProductoMasVendidoAdminResolvers<ContextType = ContextoGraphql, ParentType extends ResolversParentTypes['ProductoMasVendidoAdmin'] = ResolversParentTypes['ProductoMasVendidoAdmin']> = {
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  nombre?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  tipo?: Resolver<ResolversTypes['TipoProducto'], ParentType, ContextType>;
  unidades?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type QueryResolvers<ContextType = ContextoGraphql, ParentType extends ResolversParentTypes['Query'] = ResolversParentTypes['Query']> = {
  colaBarra?: Resolver<Array<ResolversTypes['Pedido']>, ParentType, ContextType, RequireFields<QueryColaBarraArgs, 'limit'>>;
  diagnosticoAdmin?: Resolver<ResolversTypes['DiagnosticoAdmin'], ParentType, ContextType>;
  pedido?: Resolver<Maybe<ResolversTypes['Pedido']>, ParentType, ContextType, RequireFields<QueryPedidoArgs, 'id'>>;
  pedidos?: Resolver<Array<ResolversTypes['Pedido']>, ParentType, ContextType, RequireFields<QueryPedidosArgs, 'limit'>>;
  producto?: Resolver<Maybe<ResolversTypes['Producto']>, ParentType, ContextType, RequireFields<QueryProductoArgs, 'id'>>;
  productos?: Resolver<Array<ResolversTypes['Producto']>, ParentType, ContextType, RequireFields<QueryProductosArgs, 'limit'>>;
  productosAdmin?: Resolver<Array<ResolversTypes['ProductoAdministrable']>, ParentType, ContextType, RequireFields<QueryProductosAdminArgs, 'limit'>>;
  reportePorOrigen?: Resolver<Array<ResolversTypes['ReporteOrigen']>, ParentType, ContextType, RequireFields<QueryReportePorOrigenArgs, 'limit'>>;
  resenas?: Resolver<Array<ResolversTypes['Resena']>, ParentType, ContextType, RequireFields<QueryResenasArgs, 'limit'>>;
  resumenVentasAdmin?: Resolver<ResolversTypes['ResumenVentasAdmin'], ParentType, ContextType>;
  tokenCsrf?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  usuarios?: Resolver<Array<ResolversTypes['Usuario']>, ParentType, ContextType, RequireFields<QueryUsuariosArgs, 'limit'>>;
  ventasVariedadAdmin?: Resolver<Array<ResolversTypes['VentaVariedadAdmin']>, ParentType, ContextType, RequireFields<QueryVentasVariedadAdminArgs, 'limit' | 'variedad'>>;
  yo?: Resolver<Maybe<ResolversTypes['Usuario']>, ParentType, ContextType>;
};

export type ReporteOrigenResolvers<ContextType = ContextoGraphql, ParentType extends ResolversParentTypes['ReporteOrigen'] = ResolversParentTypes['ReporteOrigen']> = {
  facturado?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  origen?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  unidades?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
};

export type ResenaResolvers<ContextType = ContextoGraphql, ParentType extends ResolversParentTypes['Resena'] = ResolversParentTypes['Resena']> = {
  autor?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  creadaEn?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  puntaje?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  texto?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type ResumenVentasAdminResolvers<ContextType = ContextoGraphql, ParentType extends ResolversParentTypes['ResumenVentasAdmin'] = ResolversParentTypes['ResumenVentasAdmin']> = {
  cantidadPorTipo?: Resolver<Array<ResolversTypes['CantidadPorTipoAdmin']>, ParentType, ContextType>;
  facturado?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  masVendido?: Resolver<Maybe<ResolversTypes['ProductoMasVendidoAdmin']>, ParentType, ContextType>;
  pedidos?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  ticketPromedio?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type UsuarioResolvers<ContextType = ContextoGraphql, ParentType extends ResolversParentTypes['Usuario'] = ResolversParentTypes['Usuario']> = {
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  rol?: Resolver<ResolversTypes['Rol'], ParentType, ContextType>;
  usuario?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type VariedadResolvers<ContextType = ContextoGraphql, ParentType extends ResolversParentTypes['Variedad'] = ResolversParentTypes['Variedad']> = {
  descripcion?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  nombre?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type VentaVariedadAdminResolvers<ContextType = ContextoGraphql, ParentType extends ResolversParentTypes['VentaVariedadAdmin'] = ResolversParentTypes['VentaVariedadAdmin']> = {
  nombre?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  productoId?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  total?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  unidades?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  variedad?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type Resolvers<ContextType = ContextoGraphql> = {
  CantidadPorTipoAdmin?: CantidadPorTipoAdminResolvers<ContextType>;
  DiagnosticoAdmin?: DiagnosticoAdminResolvers<ContextType>;
  ItemPedido?: ItemPedidoResolvers<ContextType>;
  Mesa?: MesaResolvers<ContextType>;
  Mutation?: MutationResolvers<ContextType>;
  Pedido?: PedidoResolvers<ContextType>;
  Producto?: ProductoResolvers<ContextType>;
  ProductoAdministrable?: ProductoAdministrableResolvers<ContextType>;
  ProductoMasVendidoAdmin?: ProductoMasVendidoAdminResolvers<ContextType>;
  Query?: QueryResolvers<ContextType>;
  ReporteOrigen?: ReporteOrigenResolvers<ContextType>;
  Resena?: ResenaResolvers<ContextType>;
  ResumenVentasAdmin?: ResumenVentasAdminResolvers<ContextType>;
  Usuario?: UsuarioResolvers<ContextType>;
  Variedad?: VariedadResolvers<ContextType>;
  VentaVariedadAdmin?: VentaVariedadAdminResolvers<ContextType>;
};

