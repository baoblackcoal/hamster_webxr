export function onRequest({ request, env }) {
  const url = new URL(request.url)
  if (request.headers.get('Origin') !== url.origin) return new Response(null, { status: 403 })
  let name
  if (url.pathname === '/api/vision' && request.method === 'POST') name = 'quota'
  else if (
    url.pathname === '/api/room' &&
    request.headers.get('Upgrade') === 'websocket' &&
    /^[a-f0-9]{32}$/.test(url.searchParams.get('id'))
  )
    name = 'room:' + url.searchParams.get('id')
  else return new Response(null, { status: 404 })
  return env.GARDEN.get(env.GARDEN.idFromName(name)).fetch(request)
}
