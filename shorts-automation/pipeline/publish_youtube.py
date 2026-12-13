"""用 YouTube Data API 上傳 Shorts。首次執行會開瀏覽器授權。"""
from pathlib import Path

from google.auth.exceptions import RefreshError
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

from .config import MADE_FOR_KIDS, ROOT

SCOPES = ["https://www.googleapis.com/auth/youtube.upload"]


def _creds() -> Credentials:
    token = ROOT / "token.json"
    creds = Credentials.from_authorized_user_file(str(token), SCOPES) if token.exists() else None
    if creds and creds.expired and creds.refresh_token:
        try:
            creds.refresh(Request())
        except RefreshError:  # 授權過期或被撤銷（測試中的應用程式約 7 天），重新登入一次
            print("YouTube 授權已過期，請在瀏覽器重新登入授權一次。")
            creds = None
    if not creds or not creds.valid:
        flow = InstalledAppFlow.from_client_secrets_file(str(ROOT / "client_secret.json"), SCOPES)
        creds = flow.run_local_server(port=0)
    token.write_text(creds.to_json())
    return creds


def upload(video: Path, script: dict, privacy: str = "private", publish_at: str | None = None) -> str:
    yt = build("youtube", "v3", credentials=_creds())
    tags = " ".join(script["hashtags"])
    body = {
        "snippet": {
            "title": script["title"][:95],
            "description": f'{script["description"]}\n\n{tags} #Shorts',
            "categoryId": "27",  # Education
        },
        "status": {"privacyStatus": privacy, "selfDeclaredMadeForKids": MADE_FOR_KIDS},
    }
    if publish_at:  # 排程發布：必須先是 private，YouTube 會在指定時間自動公開（ISO 8601，UTC）
        body["status"]["privacyStatus"] = "private"
        body["status"]["publishAt"] = publish_at
    req = yt.videos().insert(part="snippet,status", body=body,
                             media_body=MediaFileUpload(str(video), resumable=True))
    resp = None
    while resp is None:
        _, resp = req.next_chunk()
    return resp["id"]
