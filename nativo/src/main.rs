//! ARENA nativo: o servidor em Rust que vai NA FRENTE do servidor em Python (docs/MIGRACAO-RUST.md).
//!
//! Abre a porta 8777 na hora, entrega a tela, as capas e a ultima lista guardada, e repassa ao Python (que carrega
//! atras, numa porta so deste computador) o que o Rust ainda nao responde. A cada etapa, mais rotas passam para ca;
//! quando a ultima passar, o Python sai.
//!
//! Uso:  arena-nativo <programa do Python> [argumentos...]
//!   (o ARENA.bat, o ARENA.sh e o app do Android passam o mesmo comando que usavam para abrir o Python)

use arena_nucleo::{config, sistema};
use arena_web::{Arena, Opcoes};
use std::io::{self, Write};
use std::net::TcpListener;
use std::path::PathBuf;
use std::process::{Command, ExitStatus};
use std::time::Instant;

fn main() {
    let inicio = Instant::now();
    let argumentos: Vec<String> = std::env::args().skip(1).collect();
    if argumentos.is_empty() {
        eprintln!("Uso: arena-nativo <programa do Python> [argumentos...]");
        std::process::exit(2);
    }
    sistema::ignorar_ctrl_c();
    let raiz = raiz_do_arena();
    let porta: u16 = std::env::var("ARENA_PORTA").ok().and_then(|p| p.parse().ok()).unwrap_or(8777);
    let porta_python = porta_livre().unwrap_or(porta.wrapping_add(1));
    let no_android = std::env::var("ARENA_ANDROID_SEGREDO").ok().filter(|s| !s.is_empty());
    let escuta = config::endereco_de_escuta(&raiz.join("dados").join("config.json"));
    let arena = Arena::novo(Opcoes { raiz, porta, porta_python, segredo_android: no_android.clone(), inicio });

    // Duas threads para a rede chegam (Celeron de 4 nucleos, celular): o trabalho pesado e' do disco e do Python.
    let motor = match tokio::runtime::Builder::new_multi_thread().worker_threads(2).enable_all().build() {
        Ok(motor) => motor,
        Err(falha) => {
            eprintln!("\n  [ERRO] Nao foi possivel abrir o servidor: {falha}");
            std::process::exit(1);
        }
    };

    // 1. A porta, ja (so este computador, ou a rede se a chave estiver ligada).
    if let Err(falha) = motor.block_on(arena_web::abrir(&arena, escuta)) {
        if falha.kind() == io::ErrorKind::AddrInUse {
            eprintln!("\n  [ERRO] A porta {porta} ja esta em uso.");
            eprintln!("  O ARENA provavelmente ja esta aberto. Procure a outra");
            eprintln!("  janela preta, ou abra http://127.0.0.1:{porta} no navegador.");
        } else {
            eprintln!("\n  [ERRO] Nao foi possivel abrir o servidor: {falha}");
        }
        std::process::exit(1);
    }
    eprintln!(
        "[ARENA] Nativo: porta {porta} aberta em {} ms (o Python carrega atras, na porta {porta_python}).",
        inicio.elapsed().as_millis()
    );
    // No Android, o app so mostra a tela depois do aviso "pronto" pelo fio (a saida padrao). O Python avisa de novo
    // quando ficar pronto (o app ignora o segundo).
    if no_android.is_some() {
        let mut saida = io::stdout().lock();
        let _ = writeln!(saida, "{{\"pedido\": \"pronto\", \"endereco\": \"http://127.0.0.1:{porta}\"}}");
        let _ = saida.flush();
    }

    // 2. O Python, atras. Sai desta thread, que fica ate o fim: no Linux, o "morrer com o pai" vale para a THREAD
    //    que abriu o processo, e nao para o programa.
    let mut comando = Command::new(&argumentos[0]);
    comando
        .args(&argumentos[1..])
        .env("ARENA_ATRAS_DO_NATIVO", arena.segredo_proxy())
        .env("ARENA_PORTA_INTERNA", porta_python.to_string());
    #[cfg(unix)]
    unsafe {
        use std::os::unix::process::CommandExt;
        comando.pre_exec(|| {
            sistema::morrer_com_o_pai();
            Ok(())
        });
    }
    let mut filho = match comando.spawn() {
        Ok(filho) => filho,
        Err(falha) => {
            eprintln!("\n  [ERRO] Nao consegui abrir o Python do ARENA ({}): {falha}", argumentos[0]);
            eprintln!("  Copie de novo a pasta do ARENA inteira e abra outra vez.");
            std::process::exit(1);
        }
    };

    // 3. Quando o Python fecha, o nativo fecha junto, com o mesmo codigo (o ARENA.bat e o app decidem se reabrem).
    let status = filho.wait();
    arena.python_fechou();
    std::process::exit(codigo_da_saida(status));
}

fn codigo_da_saida(status: io::Result<ExitStatus>) -> i32 {
    match status {
        Ok(s) => {
            if let Some(c) = s.code() {
                return c;
            }
            #[cfg(unix)]
            {
                use std::os::unix::process::ExitStatusExt;
                if let Some(sinal) = s.signal() {
                    return 128 + sinal;
                }
            }
            3
        }
        Err(_) => 3,
    }
}

/// A pasta do ARENA: a de cima do servidor/, quando o nativo esta la (no PC: servidor\arena-nativo.exe); senao, a
/// pasta atual (no Android, o app abre o nativo de dentro do APK, ja na pasta do ARENA). Assim o nativo nunca grava
/// o dados/nativo numa pasta qualquer, mesmo aberto por um atalho com outra pasta de trabalho.
fn raiz_do_arena() -> PathBuf {
    if let Ok(programa) = std::env::current_exe() {
        if let Some(servidor) = programa.parent() {
            let nome = servidor.file_name().and_then(|n| n.to_str()).unwrap_or("");
            if let Some(raiz) = servidor.parent() {
                if nome.eq_ignore_ascii_case("servidor") && raiz.join("launcher").is_dir() {
                    return raiz.to_path_buf();
                }
            }
        }
    }
    std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
}

/// Uma porta livre so deste computador, para o Python (o sistema escolhe).
fn porta_livre() -> Option<u16> {
    TcpListener::bind(("127.0.0.1", 0)).ok().and_then(|l| l.local_addr().ok()).map(|a| a.port())
}
