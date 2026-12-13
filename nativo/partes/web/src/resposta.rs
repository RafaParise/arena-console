//! Respostas prontas, com os mesmos cabecalhos do servidor em Python.

use arena_nucleo::ErroArena;
use axum::body::Body;
use axum::http::{header, StatusCode};
use axum::response::{IntoResponse, Response};

pub const JSON: &str = "application/json; charset=utf-8";

/// Uma resposta 200 com o tipo e a regra de cache.
pub fn pronta(tipo: &'static str, cache: &'static str, corpo: impl Into<Body>) -> Response {
    ([(header::CONTENT_TYPE, tipo), (header::CACHE_CONTROL, cache)], corpo.into()).into_response()
}

/// Um ErroArena a caminho da tela. Uma rota que devolve Result<Response, Falha> pode usar o "?" do Rust.
#[derive(Debug)]
pub struct Falha(pub ErroArena);

impl From<ErroArena> for Falha {
    fn from(erro: ErroArena) -> Self {
        Self(erro)
    }
}

impl IntoResponse for Falha {
    fn into_response(self) -> Response {
        let codigo = StatusCode::from_u16(self.0.codigo_http()).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
        // Depois de um erro, a conexao fecha: quem errou comeca de novo.
        let cabecalhos = [(header::CONTENT_TYPE, JSON), (header::CACHE_CONTROL, "no-store"), (header::CONNECTION, "close")];
        (codigo, cabecalhos, self.0.em_json()).into_response()
    }
}
