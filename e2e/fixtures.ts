import { expect, type APIRequestContext, type Playwright } from '@playwright/test';

export async function graphql<T>(
  request: APIRequestContext,
  query: string,
  variables: Record<string, unknown> = {},
): Promise<T> {
  const csrf = await request.post('/graphql', {
    data: { query: 'query TokenCsrf { tokenCsrf }' },
  });
  expect(csrf.ok()).toBe(true);
  const csrfResult = await csrf.json() as { data?: { tokenCsrf?: string }; errors?: unknown[] };
  expect(csrfResult.errors).toBeUndefined();
  const token = csrfResult.data?.tokenCsrf;
  expect(typeof token).toBe('string');
  const response = await request.post('/graphql', {
    headers: { 'X-CSRF-Token': token as string },
    data: { query, variables },
  });
  expect(response.ok()).toBe(true);
  const result = await response.json() as { data?: T; errors?: unknown[] };
  expect(result.errors).toBeUndefined();
  expect(result.data).toBeDefined();
  return result.data as T;
}

export async function autenticarAdmin(request: APIRequestContext): Promise<void> {
  await graphql(request, `
    mutation Login($usuario: String!, $contrasena: String!) {
      login(usuario: $usuario, contrasena: $contrasena) { rol }
    }
  `, { usuario: 'admin', contrasena: 'admin' });
}

export async function prepararDatos(request: APIRequestContext): Promise<void> {
  await autenticarAdmin(request);
  await graphql(request, 'mutation Resetear { resetearE2E }');
  await graphql(request, 'mutation Sembrar { sembrarE2E }');
}

export async function reiniciarDatos(playwright: Playwright, baseURL: string | undefined): Promise<void> {
  const url = new URL(baseURL ?? '');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error('Las pruebas E2E requieren un servidor local aislado.');
  }
  const admin = await playwright.request.newContext({ baseURL });
  try {
    await prepararDatos(admin);
  } finally {
    await admin.dispose();
  }
}
