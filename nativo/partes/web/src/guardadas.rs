//! O ultimo /api/estado e o ultimo /api/catalogo, guardados em dados/nativo: na abertura seguinte, a tela aparece com
//! a lista de jogos antes de o Python terminar de carregar.

use arena_nucleo::arquivos;
use axum::body::Bytes;
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};

/// As rotas guardadas e o arquivo de cada uma.
const ROTAS: [(&str, &str); 2] = [("/api/estado", "estado.json"), ("/api/catalogo", "catalogo.json")];

pub struct Guardadas {
    pasta: PathBuf,
    corpos: Mutex<HashMap<&'static str, Bytes>>,
    /// As rotas que o Python ja respondeu NESTA abertura (o resto ainda e' da anterior).
    desta_abertura: Mutex<HashSet<&'static str>>,
}

impl Guardadas {
    pub fn ler(pasta: PathBuf) -> Self {
        let corpos = ROTAS
            .iter()
            .filter_map(|(rota, nome)| Some((*rota, Bytes::from(std::fs::read(pasta.join(nome)).ok()?))))
            .filter(|(_, corpo)| corpo.first() == Some(&b'{'))
            .collect();
        Self { pasta, corpos: Mutex::new(corpos), desta_abertura: Mutex::default() }
    }

    fn corpos(&self) -> MutexGuard<'_, HashMap<&'static str, Bytes>> {
        self.corpos.lock().unwrap_or_else(|presa| presa.into_inner())
    }

    pub fn vale_para(rota: &str) -> bool {
        ROTAS.iter().any(|(nome, _)| *nome == rota)
    }

    pub fn pegar(&self, rota: &str) -> Option<Bytes> {
        self.corpos().get(rota).cloned()
    }

    /// So se o Python ja respondeu nesta abertura: a guardada da anterior pode ter jogo que saiu da pasta.
    pub fn pegar_desta_abertura(&self, rota: &str) -> Option<Bytes> {
        let corpos = self.corpos();
        let nova = self.desta_abertura.lock().unwrap_or_else(|presa| presa.into_inner()).contains(rota);
        nova.then(|| corpos.get(rota).cloned()).flatten()
    }

    /// Guarda a resposta para a proxima abertura. O estado so e' guardado sem jogo aberto: na abertura seguinte nao
    /// ha jogo, e a tela mostraria a barra do jogo por engano.
    pub fn guardar(&self, rota: &str, corpo: Bytes) {
        let Some((rota, nome)) = ROTAS.iter().find(|(r, _)| *r == rota).copied() else { return };
        if corpo.first() != Some(&b'{') || (rota == "/api/estado" && !sem_jogo_aberto(&corpo)) {
            return;
        }
        // A trava vale ate o fim da gravacao: o disco termina com a mesma versao da memoria.
        let mut corpos = self.corpos();
        self.desta_abertura.lock().unwrap_or_else(|presa| presa.into_inner()).insert(rota);
        if corpos.get(rota) == Some(&corpo) {
            return; // igual ao que ja estava: nada a gravar
        }
        let _ = std::fs::create_dir_all(&self.pasta);
        // Sem espaco ou sem o pen drive: a proxima abertura so nao tera a lista guardada.
        let _ = arquivos::gravar_atomico(&self.pasta.join(nome), &corpo);
        corpos.insert(rota, corpo);
    }
}

/// O formato do Python: "jogo_em_andamento": {"ativo": false, "titulo": "", "id": ""}.
fn sem_jogo_aberto(corpo: &[u8]) -> bool {
    let Ok(estado) = serde_json::from_slice::<Value>(corpo) else { return false };
    match &estado["jogo_em_andamento"] {
        Value::Null | Value::Bool(false) => true,
        Value::Object(jogo) => jogo.is_empty() || jogo.get("ativo") == Some(&Value::Bool(false)),
        _ => false,
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn estado_com_jogo_nao_e_guardado() {
        assert!(sem_jogo_aberto(br#"{"jogo_em_andamento": null, "x": 1}"#));
        assert!(sem_jogo_aberto(br#"{"x": 1}"#));
        assert!(sem_jogo_aberto(br#"{"jogo_em_andamento": {"ativo": false, "titulo": "", "id": ""}}"#));
        assert!(!sem_jogo_aberto(br#"{"jogo_em_andamento": {"titulo": "Mario"}}"#));
        assert!(!sem_jogo_aberto(br#"{"jogo_em_andamento": {"ativo": true, "titulo": "}", "id": "3"}}"#));
        assert!(!sem_jogo_aberto(b"{\"cortado"));
    }

    #[test]
    fn guarda_e_le_na_abertura_seguinte() {
        let pasta = std::env::temp_dir().join(format!("arena_guardadas_{}", arena_nucleo::sistema::sorteio()));
        let primeira = Guardadas::ler(pasta.clone());
        assert!(primeira.pegar("/api/catalogo").is_none());
        primeira.guardar("/api/catalogo", Bytes::from_static(b"{\"jogos\": []}"));
        primeira.guardar("/api/estado", Bytes::from_static(b"erro"));
        primeira.guardar("/api/outra", Bytes::from_static(b"{}"));
        let segunda = Guardadas::ler(pasta.clone());
        assert_eq!(segunda.pegar("/api/catalogo").as_deref(), Some(&b"{\"jogos\": []}"[..]));
        // A lista da abertura anterior serve para mostrar, nao para gravar recorde.
        assert!(segunda.pegar_desta_abertura("/api/catalogo").is_none());
        segunda.guardar("/api/catalogo", Bytes::from_static(b"{\"jogos\": []}"));
        assert!(segunda.pegar_desta_abertura("/api/catalogo").is_some());
        assert!(segunda.pegar("/api/estado").is_none() && segunda.pegar("/api/outra").is_none());
        let _ = std::fs::remove_dir_all(&pasta);
    }
}
