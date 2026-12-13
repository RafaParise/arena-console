//! Gravar um recorde (POST /api/placar).

use crate::{abrir, Resultado};
use rusqlite::{params, Connection, TransactionBehavior};
use std::path::Path;

/// Um recorde completo: leva o apelido e o titulo dentro, para poder viajar sozinho para o ARENA de um colega.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Recorde {
    /// 32 letras sorteadas. E' o que impede o mesmo recorde de entrar duas vezes.
    pub uuid: String,
    pub apelido: String,
    pub jogo_id: String,
    pub jogo_titulo: String,
    pub pontos: u32,
    /// Data e hora em UTC, com microssegundos.
    pub registrado_em: String,
    pub dispositivo: String,
}

/// Grava o recorde e devolve quantos registros ainda esperam para ir aos colegas.
///
/// Tudo numa transacao so: ou o recorde entra inteiro, com o numero de chegada dele, ou nada muda. A contagem vem ANTES
/// de confirmar, de proposito: se esta funcao devolver erro, o recorde com certeza nao entrou, e o pedido pode ir ao
/// Python sem risco de gravar duas vezes.
pub fn gravar_recorde(arquivo: &Path, recorde: &Recorde) -> Resultado<i64> {
    let mut conexao = abrir(arquivo)?;
    // IMMEDIATE: pega a vez de escrever ja no comeco, em vez de descobrir no meio que o Python esta gravando.
    let transacao = conexao.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let chegada = proximo_seq(&transacao)?;
    transacao.execute(
        "INSERT INTO placar (uuid, apelido, jogo_id, jogo_titulo, pontos, registrado_em, dispositivo, enviado, seq)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, ?8)",
        params![recorde.uuid, recorde.apelido, recorde.jogo_id, recorde.jogo_titulo, recorde.pontos,
                recorde.registrado_em, recorde.dispositivo, chegada],
    )?;
    let pendentes = contar_pendentes(&transacao)?;
    transacao.commit()?;
    Ok(pendentes)
}

/// O proximo numero de chegada (1, 2, 3...): e' por ele, e nao pela data, que a sincronizacao sabe o que ja mandou.
fn proximo_seq(conexao: &Connection) -> Resultado<i64> {
    conexao.execute("UPDATE contador SET valor = valor + 1 WHERE nome = 'sinc'", [])?;
    conexao.query_row("SELECT valor FROM contador WHERE nome = 'sinc'", [], |linha| linha.get(0))
}

/// Recordes e partidas (terminadas, de mais de 30 s) que ainda nao foram para os colegas.
fn contar_pendentes(conexao: &Connection) -> Resultado<i64> {
    conexao.query_row(
        "SELECT (SELECT COUNT(*) FROM placar WHERE enviado = 0)
              + (SELECT COUNT(*) FROM sessao WHERE enviado = 0 AND encerrada = 1 AND segundos > 30)",
        [],
        |linha| linha.get(0),
    )
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::apoio::BancoDeTeste;

    fn recorde(uuid: &str) -> Recorde {
        Recorde {
            uuid: uuid.into(),
            apelido: "João".into(),
            jogo_id: "j'1".into(),
            jogo_titulo: "Corrida".into(),
            pontos: 99_999_999,
            registrado_em: "2026-12-13T12:00:00.000001Z".into(),
            dispositivo: "d".into(),
        }
    }

    #[test]
    fn conta_os_pendentes_e_numera_a_chegada() {
        let banco = BancoDeTeste::novo();
        banco.executar(
            "INSERT INTO sessao (uuid, apelido, jogo_id, jogo_titulo, inicio, segundos, encerrada, dispositivo, enviado)
             VALUES ('s1','Ana','j1','Corrida','t',31,1,'d',0), ('s2','Ana','j1','Corrida','t',31,1,'d',1),
                    ('s3','Ana','j1','Corrida','t',31,0,'d',0);",
        );
        assert_eq!(gravar_recorde(&banco.0, &recorde("a")).unwrap(), 2);
        assert_eq!(gravar_recorde(&banco.0, &recorde("b")).unwrap(), 3);
        let conexao = abrir(&banco.0).unwrap();
        let seqs: String =
            conexao.query_row("SELECT group_concat(seq) FROM placar ORDER BY seq", [], |linha| linha.get(0)).unwrap();
        assert_eq!(seqs, "1,2");
    }

    #[test]
    fn erro_no_meio_nao_deixa_rastro() {
        let banco = BancoDeTeste::novo();
        gravar_recorde(&banco.0, &recorde("a")).unwrap();
        assert!(gravar_recorde(&banco.0, &recorde("a")).is_err()); // o mesmo uuid
        let conexao = abrir(&banco.0).unwrap();
        let (quantos, contador): (i64, i64) = conexao
            .query_row("SELECT (SELECT COUNT(*) FROM placar), valor FROM contador", [], |l| Ok((l.get(0)?, l.get(1)?)))
            .unwrap();
        assert_eq!((quantos, contador), (1, 1));
    }

    #[test]
    fn varios_gravando_juntos_nao_perdem_nada() {
        let banco = BancoDeTeste::novo();
        std::thread::scope(|grupo| {
            for t in 0..8 {
                let arquivo = &banco.0;
                grupo.spawn(move || {
                    for i in 0..10 {
                        gravar_recorde(arquivo, &recorde(&format!("{t}-{i}"))).unwrap();
                    }
                });
            }
        });
        let conexao = abrir(&banco.0).unwrap();
        let (quantos, diferentes, maior): (i64, i64, i64) = conexao
            .query_row("SELECT COUNT(*), COUNT(DISTINCT seq), MAX(seq) FROM placar", [], |l| {
                Ok((l.get(0)?, l.get(1)?, l.get(2)?))
            })
            .unwrap();
        assert_eq!((quantos, diferentes, maior), (80, 80, 80));
    }
}
