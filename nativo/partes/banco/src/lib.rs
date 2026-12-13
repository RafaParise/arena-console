//! O banco do ARENA (dados/arena.db): recordes ("placar") e tempo de jogo ("sessao"), etapa R5.
//!
//! O Python continua dono do banco: e' ele que cria as tabelas, arruma um banco antigo e troca um estragado, na
//! abertura. O Rust so usa o que ja esta pronto, e so depois de o Python abrir. Os dois escrevem no mesmo arquivo sem
//! se atrapalhar porque o SQLite tranca o banco durante cada gravacao, ate entre programas diferentes.
//!
//! Privacidade: o banco guarda APELIDO, nunca nome completo (LGPD, art. 14).

mod placar;
mod ranking;

pub use placar::{gravar_recorde, Recorde};
pub use ranking::ler_ranking;

use rusqlite::{Connection, OpenFlags};
use std::path::Path;
use std::time::Duration;

pub type Resultado<T> = rusqlite::Result<T>;

/// Abre o banco que ja existe. Sem CREATE: criar e' com o Python. Quem chama fecha logo (a conexao fecha sozinha no
/// fim da funcao), para o pen drive poder sair e o Python poder trocar o arquivo.
fn abrir(arquivo: &Path) -> Resultado<Connection> {
    let conexao = Connection::open_with_flags(arquivo, OpenFlags::SQLITE_OPEN_READ_WRITE | OpenFlags::SQLITE_OPEN_NO_MUTEX)?;
    // Os mesmos 15 s do Python: se ele estiver gravando, espera a vez.
    conexao.busy_timeout(Duration::from_secs(15))?;
    // Menos gravacoes no disco, o que importa num pen drive (a mesma escolha do Python).
    conexao.pragma_update(None, "synchronous", "NORMAL")?;
    Ok(conexao)
}

#[cfg(test)]
pub(crate) mod apoio {
    use super::*;
    use std::path::PathBuf;

    /// As tabelas como o Python cria (servidor/arena.py, ESQUEMA e aplicar_esquema).
    const ESQUEMA: &str = "
        CREATE TABLE placar (uuid TEXT PRIMARY KEY, apelido TEXT NOT NULL, jogo_id TEXT NOT NULL,
            jogo_titulo TEXT NOT NULL, pontos INTEGER NOT NULL, registrado_em TEXT NOT NULL, dispositivo TEXT NOT NULL,
            enviado INTEGER NOT NULL DEFAULT 0, seq INTEGER);
        CREATE TABLE sessao (uuid TEXT PRIMARY KEY, apelido TEXT NOT NULL, jogo_id TEXT NOT NULL,
            jogo_titulo TEXT NOT NULL, inicio TEXT NOT NULL, segundos INTEGER NOT NULL DEFAULT 0,
            encerrada INTEGER NOT NULL DEFAULT 0, dispositivo TEXT NOT NULL, enviado INTEGER NOT NULL DEFAULT 0, seq INTEGER);
        CREATE TABLE contador (nome TEXT PRIMARY KEY, valor INTEGER NOT NULL);
        INSERT INTO contador VALUES ('sinc', 0);";

    /// Um banco novo numa pasta temporaria, que some no fim do teste.
    pub struct BancoDeTeste(pub PathBuf);

    impl BancoDeTeste {
        pub fn novo() -> Self {
            let arquivo = std::env::temp_dir().join(format!("arena_banco_{}.db", arena_nucleo::sistema::sorteio()));
            let conexao = Connection::open(&arquivo).unwrap();
            conexao.pragma_update(None, "journal_mode", "WAL").unwrap();
            conexao.execute_batch(ESQUEMA).unwrap();
            Self(arquivo)
        }

        pub fn executar(&self, sql: &str) {
            abrir(&self.0).unwrap().execute_batch(sql).unwrap();
        }
    }

    impl Drop for BancoDeTeste {
        fn drop(&mut self) {
            for fim in ["", "-wal", "-shm"] {
                let _ = std::fs::remove_file(format!("{}{fim}", self.0.display()));
            }
        }
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn nunca_cria_um_banco() {
        let arquivo = std::env::temp_dir().join(format!("arena_sem_banco_{}.db", arena_nucleo::sistema::sorteio()));
        assert!(ler_ranking(&arquivo).is_err());
        assert!(!arquivo.exists());
    }
}
