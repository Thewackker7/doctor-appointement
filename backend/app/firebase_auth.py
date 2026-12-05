import json

import firebase_admin
from firebase_admin import auth, credentials
from fastapi import HTTPException

from .config import settings


def _firebase_app():
    if not settings.firebase_project_id:
        raise HTTPException(503, "Firebase Authentication is not configured on this server")
    try:
        return firebase_admin.get_app()
    except ValueError:
        try:
            credential = credentials.Certificate(json.loads(settings.firebase_service_account_json)) if settings.firebase_service_account_json else credentials.ApplicationDefault()
            return firebase_admin.initialize_app(credential, {"projectId": settings.firebase_project_id})
        except Exception as exc:
            raise HTTPException(503, "Firebase Admin credentials are not configured correctly") from exc


def verify_firebase_id_token(id_token: str) -> dict:
    try:
        return auth.verify_id_token(id_token, app=_firebase_app(), check_revoked=True)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(401, "Invalid or expired Firebase session") from exc


def create_firebase_user(email: str, password: str, name: str):
    try:
        return auth.create_user(email=email, password=password, display_name=name, app=_firebase_app())
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(502, "Could not create the Firebase staff account") from exc


def delete_firebase_user(uid: str):
    try:
        auth.delete_user(uid, app=_firebase_app())
    except Exception:
        pass
