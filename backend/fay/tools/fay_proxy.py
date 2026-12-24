"""
Fay 单端口合并代理
把 HTTP API (5000) 和 WebSocket (10003) 合并到一个端口，
根据 WebSocket Upgrade 头自动路由，供 Cloudflare Tunnel 单域名穿透使用。
"""
import asyncio

HTTP_BACKEND = ('127.0.0.1', 5000)
WS_BACKEND = ('127.0.0.1', 10003)
LISTEN = ('127.0.0.1', 8899)


async def pipe(reader, writer):
    try:
        while True:
            chunk = await reader.read(8192)
            if not chunk:
                break
            writer.write(chunk)
            await writer.drain()
    except (ConnectionResetError, BrokenPipeError, asyncio.CancelledError):
        pass
    finally:
        try:
            writer.close()
        except Exception:
            pass


async def handle_client(client_reader, client_writer):
    # 读到完整 HTTP 头，判断是不是 WebSocket 升级请求
    head = b''
    try:
        while b'\r\n\r\n' not in head and len(head) < 65536:
            chunk = await client_reader.read(4096)
            if not chunk:
                client_writer.close()
                return
            head += chunk
    except Exception:
        client_writer.close()
        return

    lower = head.lower()
    is_ws = (b'upgrade: websocket' in lower or b'upgrade:websocket' in lower)
    backend = WS_BACKEND if is_ws else HTTP_BACKEND

    try:
        be_reader, be_writer = await asyncio.open_connection(*backend)
    except Exception:
        client_writer.close()
        return

    be_writer.write(head)
    await be_writer.drain()

    await asyncio.gather(
        pipe(client_reader, be_writer),
        pipe(be_reader, client_writer),
    )


async def main():
    server = await asyncio.start_server(handle_client, *LISTEN)
    print(f'Fay proxy listening on {LISTEN[0]}:{LISTEN[1]} -> HTTP {HTTP_BACKEND} / WS {WS_BACKEND}', flush=True)
    async with server:
        await server.serve_forever()


if __name__ == '__main__':
    asyncio.run(main())
