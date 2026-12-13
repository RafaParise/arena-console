//! Os arquivos da tela (a pasta launcher/).

use std::path::{Path, PathBuf};

/// O arquivo da tela para o caminho pedido, so dentro de launcher/ e so com nome simples (letras, numeros, ponto,
/// traco, sublinhado e barra; nada de "..", de "\" nem de "%"). O resto vai ao Python, que responde 404 ou a rota.
pub fn arquivo_da_tela(launcher: &Path, caminho: &str) -> Option<PathBuf> {
    let caminho = if caminho == "/" { "/index.html" } else { caminho };
    if ["/api/", "/toque/", "/_nativo/"].iter().any(|rota| caminho.starts_with(rota)) {
        return None;
    }
    let relativo = caminho.strip_prefix('/')?;
    let simples = relativo.split('/').all(|parte| !matches!(parte, "" | "." | ".."))
        && relativo.bytes().all(|b| b.is_ascii_alphanumeric() || b"._-/".contains(&b));
    let arquivo = launcher.join(relativo);
    (simples && arquivo.is_file()).then_some(arquivo)
}

/// O mesmo dicionario TIPOS do servidor em Python.
pub fn tipo_do_arquivo(arquivo: &Path) -> &'static str {
    let extensao = arquivo.extension().and_then(|e| e.to_str()).unwrap_or("").to_ascii_lowercase();
    match extensao.as_str() {
        "html" => "text/html; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "js" => "application/javascript; charset=utf-8",
        "json" => "application/json; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "ico" => "image/x-icon",
        _ => "application/octet-stream",
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn so_dentro_do_launcher() {
        let pasta = std::env::temp_dir().join(format!("arena_tela_{}", arena_nucleo::sistema::sorteio()));
        std::fs::create_dir_all(pasta.join("img")).unwrap();
        std::fs::write(pasta.join("index.html"), "x").unwrap();
        std::fs::write(pasta.join("img").join("a.png"), "x").unwrap();
        assert_eq!(arquivo_da_tela(&pasta, "/"), Some(pasta.join("index.html")));
        assert_eq!(arquivo_da_tela(&pasta, "/img/a.png"), Some(pasta.join("img").join("a.png")));
        for fora in ["/../segredo.txt", "/img/../index.html", "/img\\a.png", "/%2e%2e/x", "/api/estado", "//index.html",
                     "/nao-existe.js", "index.html", ""] {
            assert_eq!(arquivo_da_tela(&pasta, fora), None, "{fora}");
        }
        let _ = std::fs::remove_dir_all(&pasta);
    }
}
