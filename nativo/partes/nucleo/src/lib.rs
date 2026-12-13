//! O nucleo do ARENA em Rust: o que toda parte usa e que nao depende da rede.

pub mod arquivos;
pub mod config;
pub mod erro;
pub mod relogio;
pub mod sistema;

pub use erro::ErroArena;
