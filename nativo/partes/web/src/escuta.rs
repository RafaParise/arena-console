//! A porta do ARENA: abrir, atender cada conexao e trocar entre "so este computador" e "a rede".

use crate::confianca::DeQuem;
use crate::{repasse, rotas, Arena};
use axum::body::Body;
use axum::Router;
use hyper::body::Incoming;
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper_util::rt::{TokioIo, TokioTimer};
use std::io;
use std::net::IpAddr;
use std::sync::Arc;
use std::time::Duration;
use tokio::net::{TcpListener, TcpStream};
use tokio::task::JoinHandle;
use tower::ServiceExt;

const SO_AQUI: &str = "127.0.0.1";
/// Quanto uma conexao pode ficar calada antes de terminar o cabecalho (o mesmo tempo do servidor em Python): sem
/// isto, um colega prenderia o ARENA so abrindo conexoes.
const ESPERA_PELO_CABECALHO: Duration = Duration::from_secs(30);
/// O maior cabecalho aceito (o do navegador tem uns 600 bytes).
const MAIOR_CABECALHO: usize = 64 * 1024;

/// A escuta de agora e quem aceita as conexoes dela.
#[derive(Default)]
pub struct Escuta {
    endereco: String,
    tarefa: Option<JoinHandle<()>>,
}

/// Abre a porta pela primeira vez e comeca a esperar o Python.
pub async fn abrir(arena: &Arc<Arena>, endereco: &str) -> io::Result<()> {
    let mut escuta = arena.escuta.lock().await;
    *escuta = escutar(arena, endereco).await?;
    tokio::spawn(repasse::esperar_o_python(Arc::clone(arena)));
    Ok(())
}

async fn escutar(arena: &Arc<Arena>, endereco: &str) -> io::Result<Escuta> {
    let ouvinte = TcpListener::bind((endereco, arena.porta)).await?;
    let rotas = rotas::rotas(Arc::clone(arena));
    let tarefa = tokio::spawn(async move {
        loop {
            match ouvinte.accept().await {
                Ok((conexao, de_quem)) => {
                    tokio::spawn(conversar(conexao, de_quem.ip(), rotas.clone()));
                }
                // Conexoes demais, por exemplo: respira e tenta de novo, sem girar a toa.
                Err(_) => tokio::time::sleep(Duration::from_millis(50)).await,
            }
        }
    });
    Ok(Escuta { endereco: endereco.to_string(), tarefa: Some(tarefa) })
}

async fn conversar(conexao: TcpStream, ip: IpAddr, rotas: Router) {
    let _ = conexao.set_nodelay(true);
    let atender = service_fn(move |pedido: hyper::Request<Incoming>| {
        let mut pedido = pedido.map(Body::new);
        pedido.extensions_mut().insert(DeQuem(ip));
        rotas.clone().oneshot(pedido)
    });
    // Conexao que cai no meio e' normal (a aba fechou): nada a fazer com o erro.
    let _ = http1::Builder::new()
        .timer(TokioTimer::new())
        .header_read_timeout(ESPERA_PELO_CABECALHO)
        .max_buf_size(MAIOR_CABECALHO)
        .title_case_headers(true)
        .serve_connection(TokioIo::new(conexao), atender)
        .await;
}

/// A chave da rede mudou: fecha a escuta de agora e abre a nova. Se a nova nao abrir, volta a escutar so neste
/// computador, para a tela nunca ficar sem servidor. Devolve onde ficou.
pub async fn trocar(arena: &Arc<Arena>, nova: &str) -> String {
    let mut escuta = arena.escuta.lock().await;
    if escuta.endereco == nova {
        return escuta.endereco.clone();
    }
    if let Some(tarefa) = escuta.tarefa.take() {
        tarefa.abort();
        let _ = tarefa.await; // a porta so esta livre quando a tarefa termina de verdade
    }
    for endereco in [nova, SO_AQUI] {
        // A porta sai do sistema logo depois; tenta por pouco tempo.
        for _ in 0..20 {
            if let Ok(aberta) = escutar(arena, endereco).await {
                *escuta = aberta;
                return endereco.to_string();
            }
            tokio::time::sleep(Duration::from_millis(25)).await;
        }
        eprintln!("[ARENA] Nao consegui escutar em {endereco}.");
    }
    escuta.endereco.clear(); // nada aberto: a proxima troca tenta de novo, qualquer que seja
    SO_AQUI.to_string()
}
