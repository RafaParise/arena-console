//! Quem esta pedindo? A parte mais delicada do nativo: na duvida, a resposta e' "nao confio", e o pedido vai ao
//! Python, que decide pelas regras de sempre (checar_acesso_de_rede).

use crate::Arena;
use axum::http::{header, HeaderMap, HeaderName};
use std::net::IpAddr;

/// O endereco de quem abriu a conexao (a escuta.rs escreve; nenhum cabecalho muda isto).
#[derive(Debug, Clone, Copy)]
pub struct DeQuem(pub IpAddr);

impl DeQuem {
    /// O endereco sem o disfarce de IPv6 (::ffff:10.0.0.5 vira 10.0.0.5).
    pub fn endereco(self) -> IpAddr {
        self.0.to_canonical()
    }
}

/// O pedido veio da tela do ARENA neste mesmo aparelho? Loopback, com o Host de um nome dele (contra DNS rebinding)
/// e, no Android, com o cookie da tela (senao, quem pergunta e' outro app do celular).
pub fn local_confiavel(arena: &Arena, de_quem: DeQuem, cabecalhos: &HeaderMap) -> bool {
    de_quem.endereco().is_loopback()
        && host_confiavel(cabecalhos)
        && arena.segredo_android.as_deref().is_none_or(|segredo| cookie_confere(cabecalhos, segredo))
}

/// O pedido veio do nosso servidor em Python (mesmo aparelho e com o segredo desta abertura)?
pub fn do_python(arena: &Arena, de_quem: DeQuem, cabecalhos: &HeaderMap) -> bool {
    de_quem.endereco().is_loopback()
        && cabecalhos
            .get("x-arena-proxy")
            .is_some_and(|valor| iguais_em_tempo_constante(valor.as_bytes(), arena.segredo_proxy.as_bytes()))
}

/// O Host e' um nome deste aparelho (127.0.0.1, localhost ou ::1)? Sem Host, nao e' navegador.
fn host_confiavel(cabecalhos: &HeaderMap) -> bool {
    let mut todos = cabecalhos.get_all(header::HOST).iter();
    let Some(host) = todos.next() else { return true };
    // Dois Hosts, ou um com letra que nao se le: nao da' para confiar.
    let (Ok(host), None) = (host.to_str(), todos.next()) else { return false };
    let host = host.trim().to_ascii_lowercase();
    if host.is_empty() {
        return true;
    }
    let nome = match host.strip_prefix('[') {
        Some(resto) => resto.split(']').next().unwrap_or(""),
        None => host.rsplit_once(':').map_or(host.as_str(), |(nome, _)| nome),
    };
    matches!(nome, "127.0.0.1" | "localhost" | "::1")
}

/// O pedido veio da propria pagina do ARENA, e nao de outro site aberto no mesmo navegador? (Achado da revisao de
/// 14/11/2026: um site qualquer podia abrir conexoes aqui e ocupar as vagas de ouvinte.) O navegador conta no
/// Sec-Fetch-Site ("same-origin" na pagina do ARENA, "none" com o endereco digitado) e no Origin.
pub fn da_propria_tela(cabecalhos: &HeaderMap, porta: u16) -> bool {
    let aceito = |nome: HeaderName, confere: &dyn Fn(&str) -> bool| {
        cabecalhos
            .get_all(nome)
            .iter()
            .all(|valor| valor.to_str().is_ok_and(|texto| confere(&texto.trim().to_ascii_lowercase())))
    };
    aceito(HeaderName::from_static("sec-fetch-site"), &|site| matches!(site, "same-origin" | "none"))
        && aceito(header::ORIGIN, &|origem| {
            ["127.0.0.1", "localhost", "[::1]"].iter().any(|nome| origem == format!("http://{nome}:{porta}"))
        })
}

/// O cookie arena_segredo bate com o segredo desta abertura?
fn cookie_confere(cabecalhos: &HeaderMap, segredo: &str) -> bool {
    cabecalhos
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|cookie| cookie.to_str().ok())
        .flat_map(|cookie| cookie.split(';'))
        .filter_map(|parte| parte.split_once('='))
        .find(|(nome, _)| nome.trim() == "arena_segredo")
        .is_some_and(|(_, valor)| {
            iguais_em_tempo_constante(valor.trim().trim_matches('"').as_bytes(), segredo.as_bytes())
        })
}

/// Compara sem parar na primeira letra errada: o tempo da resposta nao conta quantas letras o chute acertou.
fn iguais_em_tempo_constante(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |soma, (x, y)| soma | (x ^ y)) == 0
}

#[cfg(test)]
mod testes {
    use super::*;
    use axum::http::HeaderValue;

    fn cabecalhos(itens: &[(&'static str, &'static [u8])]) -> HeaderMap {
        let mut mapa = HeaderMap::new();
        for (nome, valor) in itens {
            mapa.append(*nome, HeaderValue::from_bytes(valor).unwrap());
        }
        mapa
    }

    #[test]
    fn host_so_nomes_deste_aparelho() {
        assert!(host_confiavel(&cabecalhos(&[])));
        for bom in ["127.0.0.1:8777", "LOCALHOST:8777", "[::1]:8777", "localhost"] {
            assert!(host_confiavel(&cabecalhos(&[("host", bom.as_bytes())])), "{bom}");
        }
        for ruim in ["site-malvado.com:8777", "127.0.0.1.site.com", "localhost.site.com:8777", "10.0.0.5:8777"] {
            assert!(!host_confiavel(&cabecalhos(&[("host", ruim.as_bytes())])), "{ruim}");
        }
        // Letra que nao se le, ou dois Hosts: nunca vira "sem Host".
        assert!(!host_confiavel(&cabecalhos(&[("host", b"site-\xff.com")])));
        assert!(!host_confiavel(&cabecalhos(&[("host", b"127.0.0.1"), ("host", b"site.com")])));
    }

    #[test]
    fn cookie_do_android() {
        assert!(cookie_confere(&cabecalhos(&[("cookie", b"a=1; arena_segredo=abc123")]), "abc123"));
        assert!(cookie_confere(&cabecalhos(&[("cookie", b"arena_segredo=\"abc123\"")]), "abc123"));
        assert!(!cookie_confere(&cabecalhos(&[("cookie", b"arena_segredo=abc124")]), "abc123"));
        assert!(!cookie_confere(&cabecalhos(&[("cookie", b"outro=abc123")]), "abc123"));
        assert!(!cookie_confere(&cabecalhos(&[]), "abc123"));
    }

    #[test]
    fn so_a_propria_tela_ouve_os_avisos() {
        assert!(da_propria_tela(&cabecalhos(&[]), 8777));
        assert!(da_propria_tela(&cabecalhos(&[("sec-fetch-site", b"same-origin")]), 8777));
        assert!(da_propria_tela(&cabecalhos(&[("origin", b"http://127.0.0.1:8777")]), 8777));
        assert!(!da_propria_tela(&cabecalhos(&[("sec-fetch-site", b"cross-site")]), 8777));
        assert!(!da_propria_tela(&cabecalhos(&[("origin", b"https://site-malvado.com")]), 8777));
        assert!(!da_propria_tela(&cabecalhos(&[("origin", b"http://127.0.0.1:9999")]), 8777));
        assert!(!da_propria_tela(&cabecalhos(&[("origin", b"null")]), 8777));
    }

    #[test]
    fn endereco_disfarcado_de_ipv6() {
        assert!(DeQuem("::ffff:127.0.0.1".parse().unwrap()).endereco().is_loopback());
        assert!(!DeQuem("::ffff:10.0.0.5".parse().unwrap()).endereco().is_loopback());
    }
}
