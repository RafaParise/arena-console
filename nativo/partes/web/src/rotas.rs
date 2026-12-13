//! O mapa das rotas. Cada etapa da migracao acrescenta rotas aqui; o que nao estiver cai no fim ("o_resto") e vai ao
//! Python.

use crate::confianca::{da_propria_tela, do_python, local_confiavel, DeQuem};
use crate::resposta::{pronta, Falha, JSON};
use crate::{avisos, capas, escuta, recordes, repasse, tela, Arena};
use arena_nucleo::ErroArena;
use axum::body::to_bytes;
use axum::extract::{DefaultBodyLimit, Request, State};
use axum::http::{header, HeaderValue, Method, StatusCode};
use axum::middleware::{from_fn, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::any;
use axum::{Extension, Router};
use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::Duration;

type Resultado = Result<Response, Falha>;
/// Os recados do Python ao nativo sao pequenos.
const MAIOR_RECADO: usize = 16 * 1024;

pub fn rotas(arena: Arc<Arena>) -> Router {
    // "any" e nao "get"/"post": o metodo errado recebe a mesma recusa de sempre, e nao um 405 do Axum.
    Router::new()
        .route("/_nativo/pronto", any(pronto))
        .route("/_nativo/rede", any(rede))
        .route("/_nativo/evento", any(evento))
        .route("/_nativo/eventos", any(eventos))
        .route("/api/capa", any(capa))
        .route("/api/ranking", any(ranking))
        .route("/api/placar", any(placar))
        .fallback(o_resto)
        .layer(from_fn(conferir_a_forma))
        .layer(DefaultBodyLimit::disable())
        .with_state(arena)
}

/// Antes de qualquer rota: so o formato de pedido que um navegador usa. Corpo em pedacos (chunked) o servidor em
/// Python nao le, e endereco inteiro na primeira linha e' coisa de proxy.
async fn conferir_a_forma(pedido: Request, seguir: Next) -> Response {
    let estranho = pedido.uri().scheme().is_some()
        || !pedido.uri().path().starts_with('/')
        || pedido.headers().contains_key(header::TRANSFER_ENCODING);
    if estranho {
        return Falha(ErroArena::PedidoEstranho).into_response();
    }
    seguir.run(pedido).await
}

/// A tela pergunta, depois de mostrar o que estava guardado, quando o Python ficou pronto.
async fn pronto(State(arena): State<Arc<Arena>>, Extension(de_quem): Extension<DeQuem>, pedido: Request) -> Resultado {
    if pedido.method() != Method::GET {
        return Ok(repasse::repassar(&arena, de_quem, pedido).await?);
    }
    let abriu = arena.esperar_python(Duration::from_secs(60)).await;
    let mut resposta = pronta(JSON, "no-store", format!("{{\"ok\": {abriu}}}"));
    if !abriu {
        *resposta.status_mut() = StatusCode::SERVICE_UNAVAILABLE;
    }
    Ok(resposta)
}

/// O Python conta que a chave Liberar a rede mudou.
async fn rede(State(arena): State<Arc<Arena>>, Extension(de_quem): Extension<DeQuem>, pedido: Request) -> Resultado {
    if pedido.method() != Method::POST || !do_python(&arena, de_quem, pedido.headers()) {
        return Err(ErroArena::SoOArenaTrocaAEscuta.into());
    }
    let corpo = to_bytes(pedido.into_body(), MAIOR_RECADO).await.map_err(|_| ErroArena::PedidoEstranho)?;
    let recado: serde_json::Value = serde_json::from_slice(&corpo).map_err(|_| ErroArena::PedidoEstranho)?;
    let nova = if recado["escuta"] == "0.0.0.0" { "0.0.0.0" } else { "127.0.0.1" };
    let ficou = escuta::trocar(&arena, nova).await;
    Ok(ultima(pronta(JSON, "no-store", serde_json::json!({"ok": true, "escuta": ficou}).to_string())))
}

/// O Python conta que algo mudou: POST /_nativo/evento?tipo=catalogo com o corpo {"geracao": 123}.
async fn evento(State(arena): State<Arc<Arena>>, Extension(de_quem): Extension<DeQuem>, pedido: Request) -> Resultado {
    if pedido.method() != Method::POST || !do_python(&arena, de_quem, pedido.headers()) {
        return Err(ErroArena::SoOArenaMandaAviso.into());
    }
    let tipo = valor_da_consulta(pedido.uri().query().unwrap_or(""), "tipo").unwrap_or("").to_string();
    let corpo = to_bytes(pedido.into_body(), MAIOR_RECADO).await.map_err(|_| ErroArena::AvisoEstranho)?;
    let numero = arena.avisos.publicar(&tipo, &corpo)?;
    Ok(ultima(pronta(JSON, "no-store", format!("{{\"ok\": true, \"numero\": {numero}}}"))))
}

/// A tela fica ouvindo os avisos.
async fn eventos(State(arena): State<Arc<Arena>>, Extension(de_quem): Extension<DeQuem>, pedido: Request) -> Resultado {
    if pedido.method() != Method::GET {
        return Ok(repasse::repassar(&arena, de_quem, pedido).await?);
    }
    let cabecalhos = pedido.headers();
    if !local_confiavel(&arena, de_quem, cabecalhos) || !da_propria_tela(cabecalhos, arena.porta) {
        return Err(ErroArena::AvisosSoParaATela.into());
    }
    Ok(avisos::ouvir(Arc::clone(&arena), cabecalhos)?)
}

/// As capas (etapa R2): a mesma regra do Python; o que nao for o caminho simples vai a ele.
async fn capa(State(arena): State<Arc<Arena>>, Extension(de_quem): Extension<DeQuem>, pedido: Request) -> Resultado {
    if pedido.method() == Method::GET && local_confiavel(&arena, de_quem, pedido.headers()) {
        let (raiz, alvo) = (arena.raiz().to_path_buf(), pedido.uri().to_string());
        // O disco (pen drive, cartao) pode demorar: fora das threads da rede.
        let achada = tokio::task::spawn_blocking(move || capas::capa(&raiz, &alvo)).await.ok().flatten();
        if let Some((corpo, tipo)) = achada {
            if !arena.python_pronto() {
                arena.capas_antes_do_python.fetch_add(1, Ordering::SeqCst);
            }
            return Ok(pronta(tipo, "max-age=86400", corpo));
        }
    }
    Ok(repasse::repassar(&arena, de_quem, pedido).await?)
}

/// Os recordes da turma (etapa R5).
async fn ranking(State(arena): State<Arc<Arena>>, Extension(de_quem): Extension<DeQuem>, pedido: Request) -> Resultado {
    match recordes::ranking(&arena, de_quem, pedido.method(), pedido.headers()).await {
        Some(resposta) => Ok(resposta),
        None => Ok(repasse::repassar(&arena, de_quem, pedido).await?),
    }
}

/// Um recorde novo (etapa R5).
async fn placar(State(arena): State<Arc<Arena>>, Extension(de_quem): Extension<DeQuem>, pedido: Request) -> Resultado {
    match recordes::gravar(&arena, de_quem, pedido).await {
        Ok(resposta) => Ok(resposta),
        Err(pedido) => Ok(repasse::repassar(&arena, de_quem, pedido).await?),
    }
}

/// Os arquivos da tela, o que estava guardado e, para todo o resto, o Python.
async fn o_resto(State(arena): State<Arc<Arena>>, Extension(de_quem): Extension<DeQuem>, pedido: Request) -> Resultado {
    if pedido.method() == Method::GET && local_confiavel(&arena, de_quem, pedido.headers()) {
        let (launcher, caminho) = (arena.launcher.clone(), pedido.uri().path().to_string());
        let achado = tokio::task::spawn_blocking(move || {
            let arquivo = tela::arquivo_da_tela(&launcher, &caminho)?;
            Some((std::fs::read(&arquivo).ok()?, tela::tipo_do_arquivo(&arquivo)))
        });
        if let Some((corpo, tipo)) = achado.await.ok().flatten() {
            return Ok(pronta(tipo, "no-cache", corpo));
        }
        if !arena.python_pronto() {
            if let Some(corpo) = arena.guardadas.pegar(pedido.uri().path()) {
                let mut resposta = pronta(JSON, "no-store", corpo);
                resposta.headers_mut().insert("x-arena-guardado", HeaderValue::from_static("1"));
                resposta.headers_mut().insert("x-arena-nativo", HeaderValue::from_static("1"));
                return Ok(resposta);
            }
        }
    }
    Ok(repasse::repassar(&arena, de_quem, pedido).await?)
}

/// A conexao fecha depois desta resposta.
fn ultima(mut resposta: Response) -> Response {
    resposta.headers_mut().insert(header::CONNECTION, HeaderValue::from_static("close"));
    resposta
}

/// O valor de um parametro simples (tipo=catalogo), sem decodificar: quem chama confere o formato.
fn valor_da_consulta<'a>(consulta: &'a str, nome: &str) -> Option<&'a str> {
    consulta.split('&').filter_map(|parte| parte.split_once('=')).find(|(chave, _)| *chave == nome).map(|(_, v)| v)
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn parametro_simples_da_consulta() {
        assert_eq!(valor_da_consulta("tipo=catalogo", "tipo"), Some("catalogo"));
        assert_eq!(valor_da_consulta("x=1&tipo=jogo", "tipo"), Some("jogo"));
        assert_eq!(valor_da_consulta("", "tipo"), None);
        assert_eq!(valor_da_consulta("tipos=jogo", "tipo"), None);
    }
}
