from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str
    SECRET_KEY: str = "supersecretkey"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    OPENAI_API_KEY: str
    CODE_RUNNER_URL: str = "http://code-runner:8001"
    CODE_RUNNER_SECRET: str = "runner_secret"
    FIRST_ADMIN_EMAIL: str = "admin@example.com"
    FIRST_ADMIN_PASSWORD: str = "adminpassword"
    FIRST_ADMIN_NAME: str = "Admin"

    # Where the backend and the web app are reachable from the browser (for redirects after Microsoft sign-in)
    PUBLIC_URL: str = "http://localhost:8000"
    FRONTEND_URL: str = "http://localhost:3000"
    # Exams with allowed networks: use X-Forwarded-For for the student's IP (only behind your own reverse proxy)
    TRUST_PROXY_HEADERS: bool = False

    # The account type comes from the e-mail: these domains are students, these teachers (no permissions until the
    # admin gives them a subject); other e-mails may not sign up. Comma-separated, exact domains.
    STUDENT_EMAIL_DOMAINS: str = "students.finki.ukim.mk"
    TEACHER_EMAIL_DOMAINS: str = "finki.ukim.mk"
    # Personal e-mail providers anyone may sign up with (then FINKI membership is proved separately: the faculty e-mail
    # or a document). Comma-separated, exact domains.
    PERSONAL_EMAIL_DOMAINS: str = "gmail.com,googlemail.com,yahoo.com,ymail.com"

    # E-mail from the platform (confirming the address at sign-up, a link for a forgotten password). Any SMTP account:
    # e.g. a Gmail account made for the platform with an *app password* (Google account > Security > 2-Step
    # Verification > App passwords). Empty SMTP_HOST = no e-mail: accounts are confirmed at once and only the secret
    # word resets a password.
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_SECURITY: str = "starttls"      # starttls (587) | ssl (465) | none
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    MAIL_FROM: str = ""                  # the sender's address (Gmail: the same as SMTP_USER)
    MAIL_FROM_NAME: str = "ALE Admin"
    # Where the links in the e-mails lead. FRONTEND_URL when it is a real address; while the app runs on a laptop,
    # the public address of the tunnel (docker compose --profile public: Cloudflare quick tunnel) is found by itself.
    TUNNEL_METRICS_URL: str = ""         # e.g. http://tunnel:2000 (set in docker-compose.yml)

    # "I am not a robot" (Cloudflare Turnstile) at sign-up. Empty = not asked.
    TURNSTILE_SITE_KEY: str = ""
    TURNSTILE_SECRET_KEY: str = ""
    # Approve a document by itself when the AI found everything matching (otherwise the admin always decides)
    AUTO_APPROVE_DOCUMENTS: bool = False

    # Sign in with Microsoft (faculty accounts). Off unless MS_CLIENT_ID and MS_CLIENT_SECRET are set.
    MS_CLIENT_ID: str = ""
    MS_CLIENT_SECRET: str = ""
    MS_TENANT_ID: str = "organizations"   # the faculty's tenant id/domain, or "organizations" for any work account
    MS_ALLOWED_DOMAINS: str = ""          # e.g. "students.finki.ukim.mk,finki.ukim.mk" (empty = any)
    MS_AUTHORITY: str = ""                # override (tests); default https://login.microsoftonline.com/<tenant>/v2.0

    # Per-student limits (0 = no limit). Admins are never limited.
    RATE_AI_PER_MINUTE: int = 10     # AI requests (step check, hint, explanation, ...) per minute
    # AI on the platform's (admin's) key, per student per 24 hours; then: wait or add your own key (0 = no limit)
    RATE_AI_PER_DAY: int = 100   # students' AI requests on the platform's key per 24 h (teachers: no limit)
    LOG_RETENTION_DAYS: int = 180    # logs (events) older than this are deleted at start-up; 0 = keep all
    RATE_TESTS_PER_MINUTE: int = 20  # "Run tests" per minute
    RATE_CHECKS_PER_MINUTE: int = 20  # editor compiler checks per minute (extra ones are skipped silently)

    # Load (many students practising at once)
    DB_POOL_SIZE: int = 20            # database connections kept open by each backend process
    DB_MAX_OVERFLOW: int = 30         # extra connections under load
    RUNNER_BUSY_RETRY_SECONDS: float = 120  # keep retrying a busy code runner this long before giving up

    class Config:
        env_file = ".env"


settings = Settings()
