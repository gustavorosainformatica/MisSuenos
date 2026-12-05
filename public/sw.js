// Service Worker - Mis Sueños ERP PWA
// v30: Elimina cache agressivo de HTML e força Network-Only para navegação local,
// garantindo que qualquer alteração apareça imediatamente sem necessidade de Control + F5.
// v31: Expurgar cache agressivo, alinhar controles de janelas flutuantes e destravar redimensionamento
// v56: Espelho do Pedido A4 (Layout Comercial) & Romaneio de Galpão (Checklist de Expedição)
// v57: Módulo Universal de Estoque & Ficha Kardex com Rastreabilidade Total
// v58: Correção na persistência de novos clientes e sincronização dinâmica de contadores
// v59: Interface Responsiva Mobile-First (Card View, Bottom Nav 5 abas e Fullscreen Modal)
// v60: Sanfona Retrátil de KPIs Mobile (Opção A) e Cabeçalho Unificado com Voltar ao Painel
// v61: Correção estrutural do DOM mobile, Cards de Produtos/Estoque e isolamento de layout
// v62: Correção de z-index e rodapé fixo dos modais Bottom Sheet acima da bottom-nav no celular
// v63: Limpeza da barra superior mobile (oculta nova janela, Ctrl+K, breadcrumb Windows e troca estrela por lupa)
// v64: Correção do botão Abrir (Pedidos) e Ficha (Clientes) nos cards mobile
// v65: Habilitação de rolagem (.erp-scrollable-area) na tabela de Pedidos no desktop
// v66: Tabela de Pedidos padrão moderno (chip compacto de Itens + filtro STATUS no topo)
// v67: Fallback offline mínimo de navegação (Network-First) e resposta segura para instalabilidade PWA Android/iOS
const CACHE_NAME = 'missuenos-pwa-v67';
const STATIC_ASSETS = [
  '/manifest.json',
  '/favicon.ico',
  '/icon-192.png',
  '/icon-512.png',
  '/logo.png',
  '/mobile.css'
];

// Instalação do Service Worker: ativa imediatamente e baixa apenas ícones estáticos
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('[PWA SW] Aviso ao pré-carregar ícones:', err);
      });
    })
  );
});

// Ativação: expurga imediatamente apenas caches antigos e recarrega janelas só em atualização
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      const obsoletos = keys.filter((key) => key !== CACHE_NAME);
      return Promise.all(
        obsoletos.map((key) => {
          console.log('[PWA SW] Removendo cache obsoleto:', key);
          return caches.delete(key);
        })
      ).then(() => obsoletos.length);
    }).then((qtdObsoletos) => {
      if (!qtdObsoletos) return;
      // Notifica e recarrega janelas abertas apenas quando houve atualização de versão
      return self.clients.matchAll({ type: 'window' }).then((clients) => {
        for (const client of clients) {
          try {
            client.navigate(client.url);
          } catch (e) {
            console.warn('[PWA SW] Falha ao recarregar cliente:', e);
          }
        }
      });
    })
  );
  self.clients.claim();
});

// Estratégia de requisições:
// 1. APIs (/api/*): 100% REDE SEMPRE
// 2. Páginas HTML e scripts (.js, .html, /): 100% REDE DIRETA (Network-First com fallback apenas se offline)
//    Nunca guarda index.html em cache persistente local para eliminar o problema de Ctrl+F5.
// 3. Imagens e ícones: Cache com revalidação
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if (event.request.method !== 'GET') {
    return;
  }

  // 1. APIs do sistema nunca passam por cache
  if (url.pathname.startsWith('/api/')) {
    return event.respondWith(fetch(event.request));
  }

  // 2. Navegação, páginas HTML e scripts de configuração:
  // SEMPRE REDE DIRETA. Se offline, tenta o cache de emergência.
  const isNavegacaoOuHtml = event.request.mode === 'navigate' || url.pathname === '/' || url.pathname.endsWith('.html');
  const isScriptOuConfig = url.pathname.endsWith('.js') || url.pathname.endsWith('.json');

  if (isNavegacaoOuHtml || isScriptOuConfig) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          // Mantém Network-First, mas guarda um fallback offline válido para o documento inicial
          if (isNavegacaoOuHtml && networkResponse && networkResponse.ok && url.origin === self.location.origin) {
            const copiaReq = networkResponse.clone();
            const copiaRoot = (url.pathname === '/' || url.pathname === '/index.html') ? networkResponse.clone() : null;
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, copiaReq).catch(() => {});
              if (copiaRoot) {
                cache.put('/index.html', copiaRoot).catch(() => {});
              }
            }).catch(() => {});
          }
          return networkResponse;
        })
        .catch(() => {
          return caches.match(event.request).then((cachedResponse) => {
            if (cachedResponse) return cachedResponse;
            if (isNavegacaoOuHtml) {
              return caches.match('/index.html').then((idx) => idx || caches.match('/')).then((fb) => fb || Response.error());
            }
            return Response.error();
          });
        })
    );
    return;
  }

  // 3. Imagens e ícones estáticos: cache rápido
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      return cachedResponse || fetch(event.request);
    })
  );
});
