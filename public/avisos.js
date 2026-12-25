// Parte do service worker: mostra o aviso e abre a tela certa com um toque.

self.addEventListener('push', (evento) => {
  const { titulo, texto, abrir } = evento.data.json()
  // Se um aviso chegar e nada aparecer, o iPhone cancela a permissão.
  evento.waitUntil(
    self.registration.showNotification(titulo, {
      body: texto,
      icon: '/icone-192.png',
      lang: 'pt-BR',
      data: { abrir },
    }),
  )
})

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close()
  evento.waitUntil(abrirTela(evento.notification.data.abrir))
})

async function abrirTela(endereco) {
  const [janela] = await self.clients.matchAll({ type: 'window' })
  if (!janela) return self.clients.openWindow(endereco)
  await janela.focus()
  return janela.navigate(endereco)
}
