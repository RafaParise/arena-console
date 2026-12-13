//! Os avisos em tempo real (etapa R3): o Python conta que algo mudou (a lista de jogos, o jogo que fechou) e o nativo
//! repassa a tela por Server-Sent Events, uma conexao parada que so o servidor usa para falar.

use arena_nucleo::ErroArena;
use axum::body::{Body, Bytes};
use axum::http::{header, HeaderMap};
use axum::response::{IntoResponse, Response};
use serde_json::Value;
use std::collections::VecDeque;
use std::convert::Infallible;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::sync::{mpsc, watch, OwnedSemaphorePermit, Semaphore};
use tokio::time::timeout;

/// Quantos avisos ficam guardados para quem reconecta.
const GUARDADOS: usize = 64;
/// Quantas telas podem ouvir ao mesmo tempo.
const OUVINTES_NO_MAXIMO: usize = 8;
/// De quanto em quanto tempo a conexao parada recebe um sinal de vida.
const SINAL_DE_VIDA: Duration = Duration::from_secs(20);
/// Quem para de ler (aba congelada) perde a vez.
const ESPERA_PELA_TELA: Duration = Duration::from_secs(10);

#[derive(Debug, Clone, PartialEq)]
pub struct Aviso {
    numero: u64,
    tipo: String,
    dados: String,
}

pub struct Avisos {
    fila: Mutex<VecDeque<Aviso>>,
    /// O numero do ultimo aviso. Comeca na hora da abertura, em ms, para nunca repetir o de uma abertura anterior
    /// (o navegador manda o ultimo que viu, no Last-Event-ID, ao reconectar).
    ultimo: watch::Sender<u64>,
    vagas: Arc<Semaphore>,
    /// A geracao da lista de jogos no ultimo aviso "catalogo": uma lista guardada com numero menor ja mudou.
    geracao_do_catalogo: AtomicU64,
}

impl Avisos {
    pub fn novo() -> Self {
        let agora = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0);
        Self {
            fila: Mutex::default(),
            ultimo: watch::Sender::new(agora),
            vagas: Arc::new(Semaphore::new(OUVINTES_NO_MAXIMO)),
            geracao_do_catalogo: AtomicU64::new(0),
        }
    }

    fn fila(&self) -> MutexGuard<'_, VecDeque<Aviso>> {
        self.fila.lock().unwrap_or_else(|presa| presa.into_inner())
    }

    /// Poe um aviso na fila e acorda quem esta ouvindo. Devolve o numero dele.
    pub fn publicar(&self, tipo: &str, corpo: &[u8]) -> Result<u64, ErroArena> {
        if !tipo_valido(tipo) {
            return Err(ErroArena::AvisoEstranho);
        }
        let dados = dados_em_uma_linha(corpo).ok_or(ErroArena::AvisoEstranho)?;
        if tipo == "catalogo" {
            let geracao = serde_json::from_str::<Value>(&dados).ok().and_then(|d| d["geracao"].as_u64()).unwrap_or(0);
            self.geracao_do_catalogo.fetch_max(geracao, Ordering::SeqCst);
        }
        let mut fila = self.fila();
        let numero = *self.ultimo.borrow() + 1;
        fila.push_back(Aviso { numero, tipo: tipo.to_string(), dados });
        while fila.len() > GUARDADOS {
            fila.pop_front();
        }
        self.ultimo.send_replace(numero);
        Ok(numero)
    }

    pub fn geracao_do_catalogo(&self) -> u64 {
        self.geracao_do_catalogo.load(Ordering::SeqCst)
    }

    fn depois_de(&self, visto: u64) -> Vec<Aviso> {
        self.fila().iter().filter(|aviso| aviso.numero > visto).cloned().collect()
    }

    fn vaga(&self) -> Result<OwnedSemaphorePermit, ErroArena> {
        Arc::clone(&self.vagas).try_acquire_owned().map_err(|_| ErroArena::TelasDemais)
    }
}

/// A resposta que nunca termina: cada aviso novo sai na hora. Parada, nao gasta processador.
pub fn ouvir(arena: Arc<crate::Arena>, cabecalhos: &HeaderMap) -> Result<Response, ErroArena> {
    let vaga = arena.avisos.vaga()?;
    let novidade = arena.avisos.ultimo.subscribe();
    let pedido = cabecalhos.get("last-event-id").and_then(|valor| valor.to_str().ok());
    let visto = desde_onde(pedido, *novidade.borrow());
    let (enviar, receber) = mpsc::channel::<Bytes>(1);
    tokio::spawn(contar(arena, vaga, novidade, visto, enviar));
    let corpo = futures_util::stream::unfold(receber, |mut receber| async move {
        receber.recv().await.map(|texto| (Ok::<_, Infallible>(texto), receber))
    });
    let cabecalhos = [
        (header::CONTENT_TYPE, "text/event-stream; charset=utf-8"),
        (header::CACHE_CONTROL, "no-store"),
        (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        (header::CONNECTION, "close"),
        (header::HeaderName::from_static("x-arena-nativo"), "1"),
    ];
    Ok((cabecalhos, Body::from_stream(corpo)).into_response())
}

/// Manda os avisos a uma tela ate ela fechar. A vaga volta sozinha quando esta funcao termina.
async fn contar(arena: Arc<crate::Arena>, _vaga: OwnedSemaphorePermit, mut novidade: watch::Receiver<u64>,
                mut visto: u64, enviar: mpsc::Sender<Bytes>) {
    let mut texto = "retry: 3000\n\n".to_string();
    loop {
        if !matches!(timeout(ESPERA_PELA_TELA, enviar.send(Bytes::from(texto))).await, Ok(Ok(()))) {
            return; // a aba fechou, ou parou de ler
        }
        let chegou = tokio::select! {
            _ = enviar.closed() => return,
            chegou = timeout(SINAL_DE_VIDA, novidade.wait_for(|ultimo| *ultimo > visto)) => chegou.is_ok(),
        };
        texto = if chegou {
            let novos = arena.avisos.depois_de(visto);
            visto = novos.last().map_or(visto, |aviso| aviso.numero);
            em_texto(&novos)
        } else {
            ": vivo\n\n".to_string()
        };
    }
}

/// De que aviso a tela continua. Com um numero desta abertura ou de uma anterior, recebe os guardados depois dele;
/// sem numero, ou com um do futuro (relogio que voltou), so os que vierem daqui em diante.
fn desde_onde(ultimo_visto: Option<&str>, ultimo: u64) -> u64 {
    ultimo_visto.and_then(|valor| valor.trim().parse().ok()).filter(|numero| *numero <= ultimo).unwrap_or(ultimo)
}

/// O formato do Server-Sent Events: "id", "event" e "data", com uma linha em branco no fim de cada aviso.
fn em_texto(avisos: &[Aviso]) -> String {
    avisos.iter().map(|a| format!("id: {}\nevent: {}\ndata: {}\n\n", a.numero, a.tipo, a.dados)).collect()
}

/// So letras minusculas e _, ate 24 (vira o nome do evento na tela).
fn tipo_valido(tipo: &str) -> bool {
    (1..=24).contains(&tipo.len()) && tipo.bytes().all(|b| b.is_ascii_lowercase() || b == b'_')
}

/// Um objeto JSON pequeno, reescrito numa linha so (quebra de linha no meio cortaria o aviso em dois).
fn dados_em_uma_linha(corpo: &[u8]) -> Option<String> {
    if corpo.trim_ascii().is_empty() {
        return Some("{}".to_string());
    }
    let dados = serde_json::from_slice::<Value>(corpo).ok().filter(Value::is_object)?.to_string();
    (dados.len() <= 2048).then_some(dados)
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn no_formato_do_server_sent_events() {
        let avisos = Avisos::novo();
        let antes = *avisos.ultimo.borrow();
        // Setembro de 2026 em ms: a numeracao de uma abertura nova sempre passa a de uma anterior.
        assert!(antes > 1_790_000_000_000);
        assert_eq!(avisos.publicar("catalogo", b"{\"geracao\": 5}").unwrap(), antes + 1);
        avisos.publicar("jogo", b"").unwrap();
        assert_eq!(avisos.geracao_do_catalogo(), 5);
        assert_eq!(
            em_texto(&avisos.depois_de(antes)),
            format!("id: {}\nevent: catalogo\ndata: {{\"geracao\":5}}\n\nid: {}\nevent: jogo\ndata: {{}}\n\n",
                    antes + 1, antes + 2)
        );
        for _ in 0..100 {
            avisos.publicar("jogo", b"{}").unwrap();
        }
        assert_eq!(avisos.depois_de(0).len(), GUARDADOS);
    }

    #[test]
    fn so_aviso_bem_formado_entra() {
        assert!(tipo_valido("jogo_fechou"));
        for ruim in ["", "Catalogo", "catalogo\nevent: x", &"a".repeat(25)] {
            assert!(!tipo_valido(ruim), "{ruim}");
        }
        assert_eq!(dados_em_uma_linha(b"{\"a\":\n1}").as_deref(), Some("{\"a\":1}"));
        assert_eq!(dados_em_uma_linha(b"{\"a\":1}\ndata: {}"), None);
        assert_eq!(dados_em_uma_linha(b"[1, 2]"), None);
        assert_eq!(dados_em_uma_linha(format!("{{\"a\":\"{}\"}}", "x".repeat(2100)).as_bytes()), None);
    }

    #[test]
    fn de_onde_a_tela_continua() {
        assert_eq!(desde_onde(None, 500), 500);
        assert_eq!(desde_onde(Some(" 498 "), 500), 498);
        assert_eq!(desde_onde(Some("900"), 500), 500);
        assert_eq!(desde_onde(Some("abc"), 500), 500);
    }
}
