"""Configuração central do backend Moriah."""
import os
from pathlib import Path
from dotenv import load_dotenv

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")


class Config:
    # MongoDB
    mongo_url: str = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
    db_name: str = os.environ.get("DB_NAME", "moriah_mercado")

    # CORS
    allowed_origins: list[str] = [
        o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "*").split(",")
    ]

    # PDV LEGAL / Tablet Cloud
    pdv_base_url: str = os.environ.get("PDV_BASE_URL", "https://api.tabletcloud.com.br")
    pdv_client_id: str = os.environ.get("PDV_CLIENT_ID", "")
    pdv_client_secret: str = os.environ.get("PDV_CLIENT_SECRET", "")
    pdv_username: str = os.environ.get("PDV_USERNAME", "")
    pdv_password: str = os.environ.get("PDV_PASSWORD", "")
    pdv_cod_filial: str = os.environ.get("PDV_COD_FILIAL", "1")

    # Clube
    club_price_table_id: str = os.environ.get("CLUB_PRICE_TABLE_ID", "")

    # Segredos
    webhook_token: str = os.environ.get("WEBHOOK_TOKEN", "")
    admin_api_key: str = os.environ.get("ADMIN_API_KEY", "")
    admin_email: str = os.environ.get("ADMIN_EMAIL", "")
    admin_password: str = os.environ.get("ADMIN_PASSWORD", "")
    jwt_secret: str = os.environ.get("JWT_SECRET", "moriah-dev-jwt-secret")

    @property
    def pdv_configured(self) -> bool:
        return bool(
            self.pdv_client_id
            and self.pdv_client_secret
            and self.pdv_username
            and self.pdv_password
        )


config = Config()
