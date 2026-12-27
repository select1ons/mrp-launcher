//! Пинг серверов Minecraft по протоколу Server List Ping.
use std::io::{Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::time::{Duration, Instant};

use serde_json::{json, Value};

const TIMEOUT: Duration = Duration::from_secs(3);

fn put_varint(buf: &mut Vec<u8>, mut v: u32) {
    while v >= 0x80 {
        buf.push((v as u8) | 0x80);
        v >>= 7;
    }
    buf.push(v as u8);
}

fn get_varint(r: &mut impl Read) -> Result<u32, String> {
    let mut value = 0u32;
    for i in 0..5 {
        let mut b = [0u8];
        r.read_exact(&mut b).map_err(|e| e.to_string())?;
        value |= u32::from(b[0] & 0x7f) << (7 * i);
        if b[0] & 0x80 == 0 {
            return Ok(value);
        }
    }
    Err("Неверный ответ сервера".into())
}

fn send(s: &mut TcpStream, body: &[u8]) -> Result<(), String> {
    let mut packet = Vec::new();
    put_varint(&mut packet, body.len() as u32);
    packet.extend_from_slice(body);
    s.write_all(&packet).map_err(|e| e.to_string())
}

fn receive(s: &mut TcpStream) -> Result<Vec<u8>, String> {
    let len = get_varint(s)? as usize;
    if len > 2_000_000 {
        return Err("Слишком большой ответ".into());
    }
    let mut data = vec![0; len];
    s.read_exact(&mut data).map_err(|e| e.to_string())?;
    Ok(data)
}

fn ping(address: &str) -> Result<Value, String> {
    let (host, port) = match address.rsplit_once(':') {
        Some((h, p)) => (h, p.parse::<u16>().map_err(|_| "Неверный порт")?),
        None => (address, 25565),
    };
    let mut stream = (host, port)
        .to_socket_addrs()
        .map_err(|e| e.to_string())?
        .find_map(|a| TcpStream::connect_timeout(&a, TIMEOUT).ok())
        .ok_or("Сервер недоступен")?;
    stream.set_read_timeout(Some(TIMEOUT)).map_err(|e| e.to_string())?;
    stream.set_write_timeout(Some(TIMEOUT)).map_err(|e| e.to_string())?;

    // handshake: id 0, протокол 763 (1.20.1), адрес, порт, состояние 1 (status)
    let mut hello = vec![0x00];
    put_varint(&mut hello, 763);
    put_varint(&mut hello, host.len() as u32);
    hello.extend_from_slice(host.as_bytes());
    hello.extend_from_slice(&port.to_be_bytes());
    hello.push(1);
    send(&mut stream, &hello)?;

    let started = Instant::now();
    send(&mut stream, &[0x00])?;
    let response = receive(&mut stream)?;
    let mut latency = started.elapsed();

    let mut rest = response.as_slice();
    get_varint(&mut rest)?; // id пакета
    get_varint(&mut rest)?; // длина строки
    let status: Value = serde_json::from_slice(rest).map_err(|e| e.to_string())?;

    // точный пинг отдельным пакетом; если сервер не ответит, остаётся время status
    let started = Instant::now();
    let mut probe = vec![0x01];
    probe.extend_from_slice(&1u64.to_be_bytes());
    if send(&mut stream, &probe).is_ok() && receive(&mut stream).is_ok() {
        latency = started.elapsed();
    }

    Ok(json!({
        "ping": latency.as_millis() as u64,
        "online": status["players"]["online"],
        "max": status["players"]["max"],
    }))
}

#[tauri::command]
pub async fn ping_server(address: String) -> Result<Value, String> {
    tauri::async_runtime::spawn_blocking(move || ping(&address))
        .await
        .map_err(|e| e.to_string())?
}