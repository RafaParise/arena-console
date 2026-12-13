//! O repasse ao servidor em Python: tudo o que o Rust ainda nao responde. O Python escuta so em 127.0.0.1 e acredita
//! no endereco de quem pediu (X-Arena-Origem) porque o pedido leva o segredo desta abertura (X-Arena-Proxy).

use crate::confianca::DeQuem;
use crate::guardadas::Guardadas;
use crate::{Arena, Python};
use arena_nucleo::ErroArena;
use axum::body::Body;
use axum::extract::Request;
use axum::http::{header, HeaderMap, HeaderName, HeaderValue, Method, StatusCode};
use axum::response::Response;
use hyper::client::conn::http1;
use hyper_util::rt::TokioIo;
use std::net::{Ipv4Addr, SocketAddr};
use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::Duration;
use tokio::net::TcpStream;
use tokio::time::timeout;

/// Quanto um pedido espera o Python ficar pronto (a primeira abertura depois de atualizar o app, no A12, leva ~3 s;
/// com folga larga para o celular ocupado).
const ESPERA_PELO_PYTHON: Duration = Duration::from_secs(120);
/// O maior estado ou catalogo que o nativo guarda (o de 3.294 jogos tem poucos MB).
const MAIOR_GUARDADA: usize = 256 * 1024 * 1024;

/// Cabecalhos que valem so para um trecho da conversa (RFC 9110, 7.6.1) e os que so o nativo pode escrever.
const SO_DESTE_TRECHO: [&str; 10] = [
    "connection", "keep-alive", "proxy-connection", "te", "trailer", "transfer-encoding", "upgrade", "expect",
    "x-arena-origem", "x-arena-proxy",
];

fn tirar_os_deste_trecho(cabecalhos: &mut HeaderMap) {
    for nome in SO_DESTE_TRECHO {
        cabecalhos.remove(nome);
    }
}

/// Repassa o pedido e devolve a resposta do Python enquanto ela chega, sem juntar tudo na memoria. A conexao fecha
/// depois: assim, desligar a chave Liberar a rede nao deixa um colega com a conexao antiga aberta.
pub async fn repassar(arena: &Arc<Arena>, de_quem: DeQuem, mut pedido: Request) -> Result<Response, ErroArena> {
    if !arena.esperar_python(ESPERA_PELO_PYTHON).await {
        return Err(ErroArena::PythonNaoAbriu);
    }
    let rota = pedido.uri().path().to_string();
    let guardar = pedido.method() == Method::GET && Guardadas::vale_para(&rota);

    let origem = HeaderValue::try_from(de_quem.endereco().to_string()).map_err(|_| ErroArena::PedidoEstranho)?;
    let segredo = HeaderValue::from_str(&arena.segredo_proxy).map_err(|_| ErroArena::PythonNaoRespondeu)?;
    let cabecalhos = pedido.headers_mut();
    tirar_os_deste_trecho(cabecalhos);
    cabecalhos.insert("x-arena-origem", origem);
    cabecalhos.insert("x-arena-proxy", segredo);
    cabecalhos.insert(header::CONNECTION, HeaderValue::from_static("close"));

    let mut resposta = perguntar(arena.porta_python, pedido).await.ok_or(ErroArena::PythonNaoRespondeu)?;
    let cabecalhos = resposta.headers_mut();
    tirar_os_deste_trecho(cabecalhos);
    cabecalhos.insert(header::CONNECTION, HeaderValue::from_static("close"));
    // A marca de que o nativo esta na frente: com ela, a tela passa a ouvir os avisos (/_nativo/eventos).
    cabecalhos.insert(HeaderName::from_static("x-arena-nativo"), HeaderValue::from_static("1"));

    if !guardar || resposta.status() != StatusCode::OK {
        return Ok(resposta);
    }
    // O estado e a lista passam inteiros pela memoria, para ficarem guardados para a proxima abertura.
    let (partes, corpo) = resposta.into_parts();
    let corpo = axum::body::to_bytes(corpo, MAIOR_GUARDADA).await.map_err(|_| ErroArena::PythonNaoRespondeu)?;
    let (quem_guarda, copia) = (Arc::clone(arena), corpo.clone());
    tokio::task::spawn_blocking(move || quem_guarda.guardadas.guardar(&rota, copia));
    Ok(Response::from_parts(partes, Body::from(corpo)))
}

async fn perguntar(porta: u16, pedido: Request) -> Option<Response> {
    let conexao = conectar(porta, Duration::from_secs(10)).await?;
    let (mut enviar, conversa) = http1::Builder::new()
        .title_case_headers(true)
        .handshake::<_, Body>(TokioIo::new(conexao))
        .await
        .ok()?;
    tokio::spawn(conversa);
    Some(enviar.send_request(pedido).await.ok()?.map(Body::new))
}

async fn conectar(porta: u16, limite: Duration) -> Option<TcpStream> {
    let endereco = SocketAddr::from((Ipv4Addr::LOCALHOST, porta));
    let conexao = timeout(limite, TcpStream::connect(endereco)).await.ok()?.ok()?;
    let _ = conexao.set_nodelay(true);
    Some(conexao)
}

/// Bate na porta do Python ate ele abrir (so na abertura; termina sozinha) e avisa quem estava esperando.
pub async fn esperar_o_python(arena: Arc<Arena>) {
    while *arena.python.borrow() == Python::Abrindo {
        if conectar(arena.porta_python, Duration::from_millis(200)).await.is_some() {
            // So sai de "Abrindo": se ele fechou neste instante, continua fechado.
            let abriu = arena.python.send_if_modified(|estado| {
                let abrindo = *estado == Python::Abrindo;
                if abrindo {
                    *estado = Python::Pronto;
                }
                abrindo
            });
            if abriu {
                eprintln!(
                    "[ARENA] Nativo: o Python ficou pronto em {} ms ({} capas ja tinham saido daqui).",
                    arena.inicio.elapsed().as_millis(),
                    arena.capas_antes_do_python.load(Ordering::SeqCst)
                );
            }
            return;
        }
        tokio::time::sleep(Duration::from_millis(25)).await;
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn cabecalhos_que_o_nativo_controla_saem() {
        let mut cabecalhos = HeaderMap::new();
        for nome in ["X-Arena-Origem", "x-arena-proxy", "Connection", "Host", "Cookie"] {
            cabecalhos.append(HeaderName::try_from(nome).unwrap(), HeaderValue::from_static("1"));
        }
        // Repetido, para ver que sai de todas as vezes que aparece.
        cabecalhos.append("x-arena-origem", HeaderValue::from_static("10.9.9.9"));
        tirar_os_deste_trecho(&mut cabecalhos);
        let mut ficaram: Vec<_> = cabecalhos.keys().map(|nome| nome.as_str()).collect();
        ficaram.sort_unstable();
        assert_eq!(ficaram, ["cookie", "host"]);
    }
}
