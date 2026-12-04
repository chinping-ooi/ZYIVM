# Project instructions

- Reply to the user in an English / 中文 mix.
- Treat `Zyrels_Investment_Project_Proposal.md` v1.1 as the authoritative specification.
- Phase 01 scope is frozen. Implement locally; do not publish or deploy.
- Keep the backend on `127.0.0.1`. Do not add authentication, broker execution, SQLite fallbacks, or extra infrastructure.
- Missing external credentials must not prevent startup. Report actual configuration and connectivity separately; never imply a provider is connected without a successful check.
- Keep secrets in backend environment variables. Never commit populated `.env` files, expose credentials to the frontend, or log connection strings.
- Use only local `backend/.env` and `frontend/.env` configuration files. Do not create environment example/template files. Both `.env` files stay Git ignored; preserve existing values when editing.
- Keep frontend UI, backend services, provider adapters, and calculations separate. Reuse shared modules; create only files that have a purpose.
- Implement indicators in the shared Python engine when needed. Complex research algorithms need a versioned specification before implementation.
- Use npm workspaces for frontend packages and uv for Python. Commit package-lock.json; use npm ci for reproducible installs. Do not install future-phase research dependencies.
- Avoid routine browser previews, screenshots, and repeated checks. Use browser verification only for meaningful UI changes, debugging, or when the user asks.
- Run formatting, lint, type checks, and relevant tests before marking work complete. Report verification limits.
- Update README startup instructions and the phase checklist when implementation changes.
