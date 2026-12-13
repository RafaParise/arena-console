//! Data e hora em UTC no formato dos registros do ARENA ("2026-12-13T12:34:56.123456Z"), sem biblioteca de fora.
//!
//! UTC porque os recordes viajam entre computadores com fusos diferentes. Os microssegundos separam os registros que
//! uma sala inteira cria no mesmo segundo.

use std::time::{Duration, SystemTime, UNIX_EPOCH};

pub fn agora_utc() -> String {
    em_texto(SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default())
}

fn em_texto(desde_1970: Duration) -> String {
    let segundos = desde_1970.as_secs();
    let (ano, mes, dia) = data((segundos / 86_400) as i64);
    let (hora, minuto, segundo) = (segundos / 3600 % 24, segundos / 60 % 60, segundos % 60);
    format!("{ano:04}-{mes:02}-{dia:02}T{hora:02}:{minuto:02}:{segundo:02}.{:06}Z", desde_1970.subsec_micros())
}

/// Dias desde 01/01/1970 -> (ano, mes, dia). A conta comeca o ano em marco: assim, o dia 29 de fevereiro, quando existe,
/// e' o ultimo do ano, e nao atrapalha o tamanho dos outros meses. O calendario se repete a cada 400 anos (146.097 dias).
fn data(dias: i64) -> (i64, i64, i64) {
    let desde_marco_de_0 = dias + 719_468;
    let era = desde_marco_de_0.div_euclid(146_097);
    let dia_da_era = desde_marco_de_0.rem_euclid(146_097);
    let ano_da_era = (dia_da_era - dia_da_era / 1460 + dia_da_era / 36_524 - dia_da_era / 146_096) / 365;
    let dia_do_ano = dia_da_era - (365 * ano_da_era + ano_da_era / 4 - ano_da_era / 100);
    let mes_desde_marco = (5 * dia_do_ano + 2) / 153;
    let dia = dia_do_ano - (153 * mes_desde_marco + 2) / 5 + 1;
    let mes = if mes_desde_marco < 10 { mes_desde_marco + 3 } else { mes_desde_marco - 9 };
    let ano = ano_da_era + era * 400 + i64::from(mes <= 2);
    (ano, mes, dia)
}

#[cfg(test)]
mod testes {
    use super::*;

    #[test]
    fn datas_conhecidas() {
        for (segundos, micros, esperado) in [
            (0, 0, "1970-01-01T00:00:00.000000Z"),
            (951_782_400, 1, "2000-02-29T00:00:00.000001Z"),
            (1_709_251_199, 999_999, "2024-02-29T23:59:59.999999Z"),
            (1_797_163_200, 0, "2026-12-13T12:00:00.000000Z"),
            (4_107_542_400, 0, "2100-03-01T00:00:00.000000Z"), // 2100 nao e' bissexto
        ] {
            assert_eq!(em_texto(Duration::new(segundos, micros * 1000)), esperado);
        }
    }
}
