//! A configuracao (dados/config.json). Por enquanto o Rust so le; quem grava e' o Python.

use serde_json::Value;
use std::path::Path;

/// A configuracao inteira. Sem o arquivo, ou com ele estragado, um objeto vazio: o ARENA abre com o padrao.
pub fn ler(arquivo: &Path) -> Value {
    let texto = std::fs::read_to_string(arquivo).unwrap_or_default();
    // O Bloco de Notas antigo grava uma marca invisivel (BOM) no comeco.
    match serde_json::from_str(texto.trim_start_matches('\u{feff}')) {
        Ok(Value::Object(itens)) => Value::Object(itens),
        _ => Value::Object(Default::default()),
    }
}

/// "0.0.0.0" se a chave "Liberar a rede" estiver ligada, senao "127.0.0.1" (o mesmo escuta_da_config do Python).
/// So o "true" de verdade abre a rede: na duvida, o ARENA fica so neste computador.
pub fn endereco_de_escuta(arquivo: &Path) -> &'static str {
    if ler(arquivo)["permitir_rede"] == Value::Bool(true) {
        "0.0.0.0"
    } else {
        "127.0.0.1"
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn config_da_rede() {
        let arquivo = std::env::temp_dir().join(format!("arena_nativo_cfg_{}.json", crate::sistema::sorteio()));
        for (texto, esperado) in [
            ("{\"tema\": \"x\", \"permitir_rede\" : true}", "0.0.0.0"),
            ("\u{feff}{\"permitir_rede\": true}", "0.0.0.0"),
            ("{\"permitir_rede\": false}", "127.0.0.1"),
            ("{\"permitir_rede\": \"true\"}", "127.0.0.1"),
            // O nome dentro de outro campo nao vale (a busca por texto da R1 se enganava aqui).
            ("{\"nota\": {\"permitir_rede\": true}}", "127.0.0.1"),
            ("{\"permitir_rede\": true", "127.0.0.1"),
            ("[]", "127.0.0.1"),
        ] {
            std::fs::write(&arquivo, texto).unwrap();
            assert_eq!(endereco_de_escuta(&arquivo), esperado, "{texto}");
        }
        let _ = std::fs::remove_file(&arquivo);
        assert_eq!(endereco_de_escuta(Path::new("nao-existe.json")), "127.0.0.1");
    }
}
