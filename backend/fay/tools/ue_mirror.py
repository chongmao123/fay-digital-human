# -*- coding: utf-8 -*-
"""把 Fay5.6 运行包窗口里的数字人区域采集为 MJPEG，供网页前端嵌入。

shortcut: 运行包没有打包 Pixel Streaming 插件，且 DirectX 窗口无法用 PrintWindow
抓取，因此使用「置前 + 屏幕区域采集」。游戏窗口需保持可见，否则画面会停止更新。
"""
import io
import os
import time

import ctypes
try:
    ctypes.windll.shcore.SetProcessDpiAwareness(1)
except Exception:
    ctypes.windll.user32.SetProcessDPIAware()

import win32gui
from flask import Flask, Response
from PIL import ImageGrab

app = Flask(__name__)
PROCESS_NAME = os.environ.get('FAY_UE_PROCESS', 'Fay5_6-Win64-Shipping')
FPS = float(os.environ.get('FAY_UE_FPS', '12'))
# 运行包窗口里右侧是它自带的 UI，只保留左侧数字人画面。
CROP_X0, CROP_X1 = 75, 510
CROP_Y0, CROP_Y1 = 80, 1370
TARGET_WIDTH = 480


def _window_handle():
    found = []

    def cb(hwnd, _):
        if not win32gui.IsWindowVisible(hwnd):
            return
        if win32gui.GetClassName(hwnd) == 'UnrealWindow' and 'Fay5_6' in win32gui.GetWindowText(hwnd):
            found.append(hwnd)

    win32gui.EnumWindows(cb, None)
    return found[0] if found else None


def _capture():
    hwnd = _window_handle()
    if hwnd is None:
        return None
    try:
        win32gui.ShowWindow(hwnd, 9)
    except Exception:
        pass
    left, top, right, bottom = win32gui.GetWindowRect(hwnd)
    width, height = right - left, bottom - top
    x0 = max(left, 0) + CROP_X0
    y0 = max(top, 0) + CROP_Y0
    x1 = min(right, x0 + (CROP_X1 - CROP_X0))
    y1 = min(bottom, y0 + (CROP_Y1 - CROP_Y0))
    if x1 <= x0 or y1 <= y0:
        return None
    img = ImageGrab.grab(bbox=(x0, y0, x1, y1))
    if img.width > TARGET_WIDTH:
        ratio = TARGET_WIDTH / img.width
        img = img.resize((TARGET_WIDTH, int(img.height * ratio)))
    return img


@app.get('/health')
def health():
    return {'running': _window_handle() is not None, 'process': PROCESS_NAME}


@app.get('/stream.mjpg')
def stream():
    def frames():
        while True:
            img = _capture()
            if img is not None:
                buf = io.BytesIO()
                img.save(buf, 'JPEG', quality=80)
                yield (b'--frame\r\nContent-Type: image/jpeg\r\n\r\n' +
                       buf.getvalue() + b'\r\n')
            time.sleep(1.0 / FPS)

    return Response(frames(), mimetype='multipart/x-mixed-replace; boundary=frame')


if __name__ == '__main__':
    port = int(os.environ.get('FAY_UE_MIRROR_PORT', '8090'))
    app.run(host='127.0.0.1', port=port, threaded=True)
