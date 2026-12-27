// Un relais entre l'API et la base d'essai, pour jouer les pannes sans gêner les autres tests.
// Utilisé par `outage.test.ts`.
import net from 'node:net'

export interface Relay {
  /** L'adresse à donner à l'API à la place de celle de la base. */
  databaseUrl: string
  /** Combien de connexions l'API a ouvertes en ce moment. */
  connections: () => number
  /** La base s'arrête : connexions coupées, et les nouvelles sont refusées. */
  stop: () => Promise<void>
  /** La base gèle : elle accepte tout, et ne répond plus à rien. */
  freeze: () => void
  /** Tout remarche. */
  restore: () => Promise<void>
}

export async function openRelay(): Promise<Relay> {
  const target = new URL(process.env.DATABASE_URL!)
  const sockets = new Set<net.Socket>()
  let isFrozen = false

  const server = net.createServer((client) => {
    const base = net.connect(Number(target.port), target.hostname)
    sockets.add(client)
    client.on('close', () => {
      sockets.delete(client)
      base.destroy()
    })
    base.on('close', () => client.destroy())
    // Une coupure brutale est justement ce qu'on veut jouer : elle n'est pas une erreur ici.
    client.on('error', () => client.destroy())
    base.on('error', () => client.destroy())
    client.on('data', (data) => !isFrozen && base.write(data))
    base.on('data', (data) => !isFrozen && client.write(data))
  })
  const listen = (port: number) =>
    new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve))
  const cut = () => sockets.forEach((socket) => socket.destroy())

  await listen(0)
  const { port } = server.address() as net.AddressInfo
  const url = new URL(target)
  url.host = `127.0.0.1:${port}`

  return {
    databaseUrl: url.href,
    connections: () => sockets.size,
    stop: () =>
      new Promise((resolve) => {
        server.close(() => resolve())
        cut()
      }),
    freeze: () => {
      isFrozen = true
    },
    restore: async () => {
      isFrozen = false
      cut()
      if (!server.listening) await listen(port)
    },
  }
}
