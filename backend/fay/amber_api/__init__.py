# -*- coding: utf-8 -*-
"""Fay 后端的前端契约兼容层：把前端 src/api/* 需要的 REST 接口挂到 Flask 5000 端口。"""
import os

from flask import Flask

from .routes import bp
from .store import Store

__all__ = ['Store', 'create_app', 'register_amber_api']


def _default_db_path():
    return os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'amber_api.db')


def _security_headers(response):
    response.headers.setdefault('X-Content-Type-Options', 'nosniff')
    response.headers.setdefault('X-Frame-Options', 'SAMEORIGIN')
    response.headers.setdefault('Referrer-Policy', 'no-referrer')
    return response


def create_app(db_path=None):
    """独立 app，供单元测试使用（不加载 Fay 的其它组件）。"""
    app = Flask(__name__)
    app.extensions['amber_store'] = Store(db_path or _default_db_path())
    app.register_blueprint(bp)
    app.after_request(_security_headers)
    return app


def register_amber_api(app, db_path=None):
    """把兼容路由挂到 Fay 主 Flask app 上（幂等）。"""
    if 'amber_api' in app.extensions:
        return app
    app.extensions['amber_api'] = True
    app.extensions['amber_store'] = Store(db_path or _default_db_path())
    app.register_blueprint(bp)
    app.after_request(_security_headers)
    return app
