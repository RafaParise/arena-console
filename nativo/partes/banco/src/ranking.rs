//! O ranking da tela (GET /api/ranking): os cinco primeiros de cada jogo, por pontos e por tempo jogado.

use crate::{abrir, Resultado};
use rusqlite::Connection;
use serde_json::{json, Value};
use std::path::Path;

// As duas consultas sao as mesmas do Python (SQL_RANKING_PLACAR e SQL_RANKING_TEMPO, em servidor/arena.py). RANK()
// numera as posicoes dentro de cada jogo, por causa do PARTITION BY, e o empate recebe a mesma posicao.
const PLACAR: &str = "
SELECT jogo, jogo_id, apelido, pontos, posicao FROM (
    SELECT jogo_titulo AS jogo, jogo_id, apelido, MAX(pontos) AS pontos,
           RANK() OVER (PARTITION BY jogo_id ORDER BY MAX(pontos) DESC) AS posicao
    FROM placar
    GROUP BY jogo_id, apelido
)
WHERE posicao <= 5
ORDER BY jogo, posicao";

const TEMPO: &str = "
SELECT jogo, apelido, segundos, partidas, posicao FROM (
    SELECT jogo_titulo AS jogo, apelido, SUM(segundos) AS segundos, COUNT(*) AS partidas,
           RANK() OVER (PARTITION BY jogo_id ORDER BY SUM(segundos) DESC) AS posicao
    FROM sessao
    WHERE encerrada = 1 AND segundos > 30
    GROUP BY jogo_id, apelido
)
WHERE posicao <= 5
ORDER BY jogo, posicao";

/// {"placar": [...], "tempo": [...]}, com os mesmos nomes da resposta do Python.
pub fn ler_ranking(arquivo: &Path) -> Resultado<Value> {
    let conexao = abrir(arquivo)?;
    Ok(json!({"placar": recordes(&conexao)?, "tempo": tempos(&conexao)?}))
}

fn recordes(conexao: &Connection) -> Resultado<Vec<Value>> {
    let mut consulta = conexao.prepare(PLACAR)?;
    let linhas = consulta.query_map([], |l| {
        Ok(json!({
            "jogo": l.get::<_, String>(0)?,
            "jogo_id": l.get::<_, String>(1)?,
            "apelido": l.get::<_, String>(2)?,
            "pontos": l.get::<_, i64>(3)?,
            "posicao": l.get::<_, i64>(4)?,
        }))
    })?;
    linhas.collect()
}

fn tempos(conexao: &Connection) -> Resultado<Vec<Value>> {
    let mut consulta = conexao.prepare(TEMPO)?;
    let linhas = consulta.query_map([], |l| {
        Ok(json!({
            "jogo": l.get::<_, String>(0)?,
            "apelido": l.get::<_, String>(1)?,
            "segundos": l.get::<_, i64>(2)?,
            "partidas": l.get::<_, i64>(3)?,
            "posicao": l.get::<_, i64>(4)?,
        }))
    })?;
    linhas.collect()
}

#[cfg(test)]
mod testes {
    use super::*;
    use crate::apoio::BancoDeTeste;

    #[test]
    fn empate_divide_a_posicao_e_so_o_melhor_de_cada_um_conta() {
        let banco = BancoDeTeste::novo();
        banco.executar(
            "INSERT INTO placar (uuid, apelido, jogo_id, jogo_titulo, pontos, registrado_em, dispositivo) VALUES
             ('1','Ana','j1','Corrida',100,'t','d'), ('2','Ana','j1','Corrida',300,'t','d'),
             ('3','Beto','j1','Corrida',300,'t','d'), ('4','Caio','j1','Corrida',50,'t','d');",
        );
        let ranking = ler_ranking(&banco.0).unwrap();
        let lista = ranking["placar"].as_array().unwrap();
        assert_eq!(lista.len(), 3);
        assert_eq!((&lista[0]["pontos"], &lista[0]["posicao"]), (&json!(300), &json!(1)));
        assert_eq!(lista[1]["posicao"], 1);
        assert_eq!((&lista[2]["apelido"], &lista[2]["posicao"]), (&json!("Caio"), &json!(3)));
    }

    #[test]
    fn partida_aberta_ou_de_30_segundos_nao_conta() {
        let banco = BancoDeTeste::novo();
        banco.executar(
            "INSERT INTO sessao (uuid, apelido, jogo_id, jogo_titulo, inicio, segundos, encerrada, dispositivo) VALUES
             ('1','Ana','j1','Corrida','t',31,1,'d'), ('2','Ana','j1','Corrida','t',30,1,'d'),
             ('3','Ana','j1','Corrida','t',900,0,'d');",
        );
        let tempo = &ler_ranking(&banco.0).unwrap()["tempo"];
        assert_eq!(tempo, &json!([{"jogo": "Corrida", "apelido": "Ana", "segundos": 31, "partidas": 1, "posicao": 1}]));
    }
}
