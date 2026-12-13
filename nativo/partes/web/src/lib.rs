//! As rotas do ARENA em Axum, na frente do servidor em Python (docs/MIGRACAO-RUST.md).
//!
//! O nativo responde sozinho SO a pedido local confiavel (confianca.rs). Todo o resto vai ao Python (repasse.rs),
//! que confere como sempre: ROTAS_REDE_EXTERNA, Host, segredo do Android, Content-Type do POST.
//! De proposito, nao ha CORS: nenhum outro site aberto no navegador pode ler as respostas do ARENA.

mod avisos;
mod capas;
mod confianca;
mod escuta;
mod guardadas;
mod recordes;
mod repasse;
mod resposta;
mod rotas;
mod tela;

pub use escuta::abrir;

use arena_nucleo::sistema;
use avisos::Avisos;
use guardadas::Guardadas;
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicU64;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::watch;

/// Como esta o servidor em Python, que carrega atras do nativo.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Python {
    Abrindo,
    Pronto,
    Fechou,
}

/// O que quem abre o nativo escolhe.
pub struct Opcoes {
    pub raiz: PathBuf,
    pub porta: u16,
    pub porta_python: u16,
    /// No Android, o segredo da tela (o cookie que o app poe no WebView): sem ele, quem pergunta e' outro app.
    pub segredo_android: Option<String>,
    pub inicio: Instant,
}

/// O que todas as rotas dividem.
pub struct Arena {
    raiz: PathBuf,
    launcher: PathBuf,
    porta: u16,
    porta_python: u16,
    /// O segredo entre o nativo e o Python: so com ele o Python acredita no X-Arena-Origem.
    segredo_proxy: String,
    segredo_android: Option<String>,
    python: watch::Sender<Python>,
    guardadas: Guardadas,
    avisos: Avisos,
    escuta: tokio::sync::Mutex<escuta::Escuta>,
    inicio: Instant,
    /// Quantas capas sairam daqui antes de o Python ficar pronto (a medida da etapa R2).
    capas_antes_do_python: AtomicU64,
}

impl Arena {
    pub fn novo(opcoes: Opcoes) -> Arc<Self> {
        Arc::new(Self {
            launcher: opcoes.raiz.join("launcher"),
            guardadas: Guardadas::ler(opcoes.raiz.join("dados").join("nativo")),
            raiz: opcoes.raiz,
            porta: opcoes.porta,
            porta_python: opcoes.porta_python,
            segredo_proxy: sistema::segredo(),
            segredo_android: opcoes.segredo_android,
            python: watch::Sender::new(Python::Abrindo),
            avisos: Avisos::novo(),
            escuta: Default::default(),
            inicio: opcoes.inicio,
            capas_antes_do_python: AtomicU64::new(0),
        })
    }

    pub fn segredo_proxy(&self) -> &str {
        &self.segredo_proxy
    }

    pub fn raiz(&self) -> &Path {
        &self.raiz
    }

    /// O Python fechou: quem esperava por ele recebe a resposta na hora.
    pub fn python_fechou(&self) {
        self.python.send_replace(Python::Fechou);
    }

    fn python_pronto(&self) -> bool {
        *self.python.borrow() == Python::Pronto
    }

    /// Espera o Python ficar pronto. false se ele fechou ou passou do tempo.
    async fn esperar_python(&self, limite: Duration) -> bool {
        let mut estado = self.python.subscribe();
        let chegou = tokio::time::timeout(limite, estado.wait_for(|agora| *agora != Python::Abrindo)).await;
        matches!(chegou, Ok(Ok(agora)) if *agora == Python::Pronto)
    }
}
