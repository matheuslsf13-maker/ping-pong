import { get, put, BlobPreconditionFailedError } from '@vercel/blob'

/**
 * O BANCO DO PING-PONG: um arquivo so (jogadores, plays e partidas) no Vercel Blob
 * privado do projeto. Quem le pega o arquivo e a etiqueta (ETag); quem grava manda o
 * arquivo novo com a etiqueta em que se baseou, e a gravacao so passa se ninguem
 * gravou no meio (If-Match). Se alguem gravou, volta 412 com o arquivo de agora e o
 * celular refaz o que tinha para enviar por cima dele (src/lib/store.tsx). Aberto de
 * proposito: quem tem o link anota (dono, 08/12/2026).
 */
// a previa (teste) grava noutro arquivo: o teste nunca suja o banco da festa
const CAMINHO = process.env.VERCEL_ENV === 'production' ? 'ping-pong/dados.json' : 'ping-pong/dados-previa.json'
const SEM_CACHE = { 'Cache-Control': 'no-store' }
// varios celulares perguntam a cada 5 s: a mesma instancia responde da memoria por 3 s
let memoria = null
// a Vercel comprime a resposta e marca a etiqueta como fraca (W/"..."): o Blob so aceita a forte
const forte = (etag) => (etag ? etag.replace(/^W\//, '') : null)

async function ler(fresco) {
  if (!fresco && memoria && Date.now() - memoria.em < 3000) return memoria
  const r = await get(CAMINHO, { access: 'private', useCache: false, ifNoneMatch: memoria?.etag })
  if (!r) return (memoria = null)
  if (r.statusCode === 304 && memoria) {
    memoria.em = Date.now()
    return memoria
  }
  memoria = { etag: forte(r.blob.etag), texto: await new Response(r.stream).text(), em: Date.now() }
  return memoria
}

const json = (corpo, status, etag) =>
  new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json', ...SEM_CACHE, ...(etag ? { ETag: etag } : {}) } })

export async function GET(request) {
  const atual = await ler(false)
  // ainda vazio: o celular comeca do historico que ja vem no app
  if (!atual) return json({ vazio: true }, 404)
  if (forte(request.headers.get('if-none-match')) === atual.etag) return new Response(null, { status: 304, headers: { ETag: atual.etag, ...SEM_CACHE } })
  return new Response(atual.texto, { headers: { 'Content-Type': 'application/json', ETag: atual.etag, ...SEM_CACHE } })
}

export async function PUT(request) {
  const texto = await request.text()
  let d
  try {
    d = JSON.parse(texto)
  } catch {
    return json({ erro: 'arquivo invalido' }, 400)
  }
  if (texto.length > 2_000_000 || !Array.isArray(d?.jogadores) || !Array.isArray(d?.plays) || !Array.isArray(d?.partidas)) return json({ erro: 'arquivo invalido' }, 400)

  const base = forte(request.headers.get('if-match'))
  try {
    // sem etiqueta = o primeiro a gravar; so passa se o arquivo ainda nao existe
    if (!base && (await ler(true))) throw new BlobPreconditionFailedError()
    const r = await put(CAMINHO, texto, {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
      ...(base ? { ifMatch: base } : {}),
    })
    memoria = { etag: forte(r.etag), texto, em: Date.now() }
    return json({ etag: r.etag }, 200, r.etag)
  } catch (erro) {
    if (!(erro instanceof BlobPreconditionFailedError)) throw erro
    const atual = await ler(true)
    return json({ dados: atual ? JSON.parse(atual.texto) : null, etag: atual?.etag ?? null }, 412)
  }
}
