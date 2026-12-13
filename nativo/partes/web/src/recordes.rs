//! Os recordes e o ranking (etapa R5). O Rust responde o caminho simples, que e' o da tela do ARENA. Tudo o que fugir
//! dele (pontuacao escrita torta, jogo que saiu da lista, banco com problema) vai ao Python, que tem as mensagens.
//!
//! A regra de ouro daqui: depois de gravar um recorde, nunca repassar o pedido. Ele entraria duas vezes.

use crate::confianca::{da_propria_tela, local_confiavel, DeQuem};
use crate::resposta::{pronta, JSON};
use crate::Arena;
use arena_banco::Recorde;
use arena_nucleo::{config, relogio, sistema};
use axum::body::{to_bytes, Body};
use axum::extract::Request;
use axum::http::{header, HeaderMap, HeaderValue, Method};
use axum::response::Response;
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::Arc;

/// Um recorde tem pouco mais de 100 letras.
const MAIOR_PEDIDO: usize = 16 * 1024;
const PONTOS_MAXIMOS: u64 = 99_999_999;
const MAIOR_APELIDO: usize = 24;

/// O ranking, se der para responder daqui.
pub async fn ranking(arena: &Arc<Arena>, de_quem: DeQuem, metodo: &Method, cabecalhos: &HeaderMap) -> Option<Response> {
    // Antes de o Python abrir, o banco pode estar sendo criado ou arrumado por ele.
    if metodo != Method::GET || !arena.python_pronto() || !local_confiavel(arena, de_quem, cabecalhos) {
        return None;
    }
    let arquivo = banco(arena);
    let lido = tokio::task::spawn_blocking(move || arena_banco::ler_ranking(&arquivo)).await.ok()?;
    Some(do_rust(lido.map_err(avisar).ok()?))
}

/// Grava o recorde, ou devolve o pedido inteiro para ir ao Python.
pub async fn gravar(arena: &Arc<Arena>, de_quem: DeQuem, pedido: Request) -> Result<Response, Request> {
    let simples = pedido.method() == Method::POST
        && arena.python_pronto()
        && local_confiavel(arena, de_quem, pedido.headers())
        && da_propria_tela(pedido.headers(), arena.porta)
        && json_pequeno(pedido.headers());
    if !simples {
        return Err(pedido);
    }
    let (partes, corpo) = pedido.into_parts();
    let Ok(corpo) = to_bytes(corpo, MAIOR_PEDIDO).await else {
        // Quem mandava parou no meio: o Python recebe um corpo vazio e recusa.
        return Err(Request::from_parts(partes, Body::empty()));
    };
    let (quem_grava, copia) = (Arc::clone(arena), corpo.clone());
    let gravado = tokio::task::spawn_blocking(move || {
        let recorde = montar(&quem_grava, &copia)?;
        arena_banco::gravar_recorde(&banco(&quem_grava), &recorde).map_err(avisar).ok()
    });
    match gravado.await.ok().flatten() {
        Some(pendentes) => Ok(do_rust(json!({"ok": true, "pendentes": pendentes}))),
        None => Err(Request::from_parts(partes, Body::from(corpo))),
    }
}

fn banco(arena: &Arena) -> PathBuf {
    arena.raiz().join("dados").join("arena.db")
}

fn avisar(falha: impl std::fmt::Display) {
    eprintln!("[ARENA] Nativo: o banco de recordes nao respondeu ({falha}); quem responde e' o Python.");
}

/// A resposta, com a marca de que saiu do Rust (os testes conferem quem respondeu).
fn do_rust(dados: Value) -> Response {
    let mut resposta = pronta(JSON, "no-store", dados.to_string());
    for marca in ["x-arena-nativo", "x-arena-rust"] {
        resposta.headers_mut().insert(marca, HeaderValue::from_static("1"));
    }
    resposta
}

/// Um JSON pequeno, com o tamanho dito antes? (O "application/json" obriga um site de fora a pedir licenca ao
/// navegador, e o ARENA nunca da': a mesma protecao do Python.)
fn json_pequeno(cabecalhos: &HeaderMap) -> bool {
    let unico = |nome| {
        let mut todos = cabecalhos.get_all(nome).iter();
        match (todos.next().and_then(|valor: &HeaderValue| valor.to_str().ok()), todos.next()) {
            (Some(texto), None) => Some(texto),
            _ => None,
        }
    };
    let tipo = unico(header::CONTENT_TYPE).and_then(|texto| texto.split(';').next()).unwrap_or("");
    let tamanho = unico(header::CONTENT_LENGTH).and_then(|texto| texto.trim().parse::<usize>().ok());
    tipo.trim().eq_ignore_ascii_case("application/json") && tamanho.is_some_and(|bytes| bytes <= MAIOR_PEDIDO)
}

/// O recorde do pedido, ou None se qualquer parte fugir do caminho simples.
fn montar(arena: &Arena, corpo: &[u8]) -> Option<Recorde> {
    let dados: Value = serde_json::from_slice(corpo).ok()?;
    let pontos = pontos(&dados["pontos"])?;
    let apelido = apelido(dados["apelido"].as_str()?)?;
    let (jogo_id, jogo_titulo) = achar_jogo(arena, dados["jogo_id"].as_str()?)?;
    // O codigo deste aparelho quem decide e' o Python, ao abrir; aqui so se le.
    let config = config::ler(&arena.raiz().join("dados").join("config.json"));
    let dispositivo = config["dispositivo_id"].as_str().filter(|codigo| (1..=40).contains(&codigo.chars().count()))?;
    Some(Recorde {
        uuid: sistema::segredo(),
        apelido,
        jogo_id,
        jogo_titulo,
        pontos,
        registrado_em: relogio::agora_utc(),
        dispositivo: dispositivo.to_string(),
    })
}

/// Um numero inteiro de 0 a 99.999.999, ou o mesmo numero escrito so com algarismos.
fn pontos(valor: &Value) -> Option<u32> {
    let numero = match valor {
        Value::Number(numero) => numero.as_u64()?,
        Value::String(texto) if !texto.is_empty() && texto.bytes().all(|b| b.is_ascii_digit()) => texto.parse().ok()?,
        _ => return None,
    };
    (numero <= PONTOS_MAXIMOS).then_some(numero as u32)
}

/// O mesmo limpar_apelido do Python, para o apelido comum: letras (com ou sem acento), numeros e sinais do teclado.
/// Emoji, outro alfabeto ou caractere de controle: quem limpa e' o Python.
fn apelido(texto: &str) -> Option<String> {
    let comum = |c: char| matches!(c, ' '..='~' | 'À'..='ÿ');
    if !texto.chars().all(comum) {
        return None;
    }
    let sem_aspas: String = texto.chars().filter(|c| !matches!(c, '"' | '\\')).collect();
    let limpo = sem_aspas.split_whitespace().collect::<Vec<_>>().join(" ");
    let cortado: String = limpo.chars().take(MAIOR_APELIDO).collect();
    (!cortado.is_empty()).then_some(cortado)
}

/// (id, titulo) do jogo na lista que a tela esta vendo. So vale a lista desta abertura e que nao mudou depois.
fn achar_jogo(arena: &Arena, id: &str) -> Option<(String, String)> {
    let catalogo: Value = serde_json::from_slice(&arena.guardadas.pegar_desta_abertura("/api/catalogo")?).ok()?;
    if catalogo["geracao"].as_u64()? < arena.avisos.geracao_do_catalogo() {
        return None;
    }
    let jogo = catalogo["jogos"].as_array()?.iter().find(|jogo| jogo["id"] == id)?;
    Some((id.to_string(), jogo["titulo"].as_str()?.to_string()))
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn pontuacao_so_do_jeito_simples() {
        for (valor, esperado) in [
            (json!(0), Some(0)),
            (json!(99_999_999), Some(99_999_999)),
            (json!("0042"), Some(42)),
            (json!(100_000_000), None),
            (json!(-1), None),
            (json!(5.0), None), // o Python aceita: quem responde e' ele
            (json!(true), None),
            (json!(" 5 "), None),
            (json!("٣"), None), // algarismo arabe
            (json!("99999999999999999999999"), None),
            (json!(""), None),
            (Value::Null, None),
        ] {
            assert_eq!(pontos(&valor), esperado, "{valor}");
        }
    }

    #[test]
    fn apelido_como_o_python_limpa() {
        for (texto, esperado) in [
            ("Ana", Some("Ana")),
            ("  João   \"o\\ brabo\"  ", Some("João o brabo")),
            ("abcdefghijklmnopqrstuvwxyz", Some("abcdefghijklmnopqrstuvwx")),
            ("abcdefghijklmnopqrstuvw xyz", Some("abcdefghijklmnopqrstuvw ")), // o Python tambem corta depois
            ("", None),
            ("\"\"", None),
            ("Ana\t", None),
            ("Ana\u{a0}", None),
            ("Ana 😀", None),
        ] {
            assert_eq!(apelido(texto).as_deref(), esperado, "{texto:?}");
        }
    }

    #[test]
    fn so_json_pequeno_com_o_tamanho_dito() {
        let cabecalhos = |itens: &[(&'static str, &'static str)]| {
            let mut mapa = HeaderMap::new();
            for (nome, valor) in itens {
                mapa.append(*nome, HeaderValue::from_static(valor));
            }
            mapa
        };
        assert!(json_pequeno(&cabecalhos(&[("content-type", "Application/JSON; charset=utf-8"), ("content-length", "90")])));
        assert!(!json_pequeno(&cabecalhos(&[("content-type", "application/json")])));
        assert!(!json_pequeno(&cabecalhos(&[("content-type", "text/plain"), ("content-length", "90")])));
        assert!(!json_pequeno(&cabecalhos(&[("content-type", "application/json"), ("content-length", "16385")])));
        assert!(!json_pequeno(&cabecalhos(&[
            ("content-type", "application/json"), ("content-type", "text/plain"), ("content-length", "90"),
        ])));
    }
}
