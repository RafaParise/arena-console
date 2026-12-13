//! Os erros do ARENA, cada um com nome (ideia do Atlas Games, do aluno DOOK3DS).
//!
//! Em vez de espalhar textos e codigos pelo programa, cada problema e' um item desta lista, com a mensagem que a
//! tela mostra (sempre dizendo o que fazer) e o codigo HTTP dele. O compilador avisa se um ficar sem codigo.

use thiserror::Error;

#[derive(Debug, Clone, PartialEq, Eq, Error)]
pub enum ErroArena {
    #[error("Pedido que o ARENA nao entendeu. Recarregue a tela do ARENA (F5).")]
    PedidoEstranho,
    #[error("So o proprio ARENA troca a escuta. Use a chave Liberar a rede nos Ajustes.")]
    SoOArenaTrocaAEscuta,
    #[error("So o proprio ARENA manda avisos para a tela.")]
    SoOArenaMandaAviso,
    #[error("Os avisos do ARENA sao so para a tela do ARENA neste aparelho.")]
    AvisosSoParaATela,
    #[error("Aviso que o servidor nativo nao entendeu. Atualize o ARENA inteiro.")]
    AvisoEstranho,
    #[error("Ha telas demais abertas no ARENA. Feche as abas repetidas.")]
    TelasDemais,
    #[error("O servidor do ARENA ainda nao abriu (ou fechou). Espere uns segundos e recarregue a tela; se nao voltar, feche e abra o ARENA de novo.")]
    PythonNaoAbriu,
    #[error("O servidor do ARENA nao respondeu. Espere uns segundos: ele costuma voltar sozinho. Se nao voltar, feche e abra o ARENA de novo.")]
    PythonNaoRespondeu,
}

impl ErroArena {
    /// O codigo HTTP que acompanha a mensagem.
    pub fn codigo_http(&self) -> u16 {
        match self {
            Self::PedidoEstranho | Self::AvisoEstranho => 400,
            Self::SoOArenaTrocaAEscuta | Self::SoOArenaMandaAviso | Self::AvisosSoParaATela => 403,
            Self::PythonNaoRespondeu => 502,
            Self::TelasDemais | Self::PythonNaoAbriu => 503,
        }
    }

    /// O corpo da resposta, no mesmo formato do servidor em Python: {"ok": false, "erro": "..."}.
    pub fn em_json(&self) -> String {
        serde_json::json!({"ok": false, "erro": self.to_string()}).to_string()
    }
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn o_erro_diz_o_codigo_e_o_que_fazer() {
        assert_eq!(ErroArena::TelasDemais.codigo_http(), 503);
        let corpo: serde_json::Value = serde_json::from_str(&ErroArena::PedidoEstranho.em_json()).unwrap();
        assert_eq!(corpo["ok"], false);
        assert!(corpo["erro"].as_str().unwrap().contains("Recarregue"));
    }
}
