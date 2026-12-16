/** Rutas internas de Metálicas Romero. Evita convertir /prices en //prices. */
export function parseApiRoute(endpoint) {
  if (typeof endpoint !== 'string' || !endpoint.startsWith('/') || endpoint.startsWith('//')) {
    throw new Error('Ruta interna inválida.');
  }
  const base = 'https://romero.internal';
  const parsed = new URL(endpoint, base);
  if (parsed.origin !== base || !parsed.pathname.startsWith('/') || parsed.pathname.startsWith('//')) {
    throw new Error('Ruta interna inválida.');
  }
  return {path: parsed.pathname, query: parsed.searchParams};
}
