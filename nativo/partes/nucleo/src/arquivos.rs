//! Gravacao atomica: ou o arquivo antigo continua inteiro, ou o novo aparece inteiro. E' o que salva o pen drive
//! tirado no meio da gravacao. A mesma regra do arena.gravar_texto_atomico do Python.

use crate::sistema;
use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::time::Duration;

const TENTATIVAS: u32 = 5;

/// Grava num temporario de nome unico, espera o disco confirmar e troca pelo arquivo de verdade.
pub fn gravar_atomico(destino: &Path, conteudo: &[u8]) -> io::Result<()> {
    let mut nome = destino.as_os_str().to_owned();
    nome.push(format!(".{:x}.tmp", sistema::sorteio()));
    let temporario = PathBuf::from(nome);
    let feito = escrever(&temporario, conteudo).and_then(|()| trocar(&temporario, destino));
    if feito.is_err() {
        let _ = fs::remove_file(&temporario);
    }
    feito
}

fn escrever(arquivo: &Path, conteudo: &[u8]) -> io::Result<()> {
    let mut saida = fs::File::create(arquivo)?;
    saida.write_all(conteudo)?;
    saida.sync_all()
}

/// No Windows a troca falha ("Acesso negado") se alguem estiver lendo o destino naquele instante. Passa logo.
fn trocar(temporario: &Path, destino: &Path) -> io::Result<()> {
    let mut tentativa = 1;
    loop {
        match fs::rename(temporario, destino) {
            Err(falha) if falha.kind() == io::ErrorKind::PermissionDenied && tentativa < TENTATIVAS => {
                tentativa += 1;
                std::thread::sleep(Duration::from_millis(50));
            }
            resultado => return resultado,
        }
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn troca_o_arquivo_inteiro_e_nao_deixa_resto() {
        let pasta = std::env::temp_dir().join(format!("arena_gravar_{}", sistema::sorteio()));
        fs::create_dir_all(&pasta).unwrap();
        let destino = pasta.join("config.json");
        gravar_atomico(&destino, b"antigo").unwrap();
        // Varias gravacoes ao mesmo tempo: no fim, um dos textos inteiro, e nenhum temporario esquecido.
        std::thread::scope(|grupo| {
            for n in 0..8u8 {
                let destino = &destino;
                grupo.spawn(move || gravar_atomico(destino, &[b'a' + n; 5000]).unwrap());
            }
        });
        let ficou = fs::read(&destino).unwrap();
        assert_eq!(ficou.len(), 5000);
        assert!(ficou.iter().all(|letra| *letra == ficou[0]));
        assert_eq!(fs::read_dir(&pasta).unwrap().count(), 1);
        // Pasta que nao existe: erro, e nada de temporario.
        assert!(gravar_atomico(&pasta.join("falta").join("x.json"), b"x").is_err());
        let _ = fs::remove_dir_all(&pasta);
    }
}
