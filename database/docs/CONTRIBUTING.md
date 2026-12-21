# Contributing

Proposed rules; the project owner should confirm them.

1. Branch from `main` as `feature/...`, `fix/...` or `docs/...`.
2. Keep commits small with clear messages.
3. Open a pull request saying what changed and how it was tested.
4. Never commit `.env` files or credentials.

## Code
- Python: PEP 8. Run the backend from `backend/`.
- React: one component per file; prediction API calls go through `services/api.js`, auth calls through `api/AuthClient.js`.

## Before a pull request
- [ ] Backend starts and `/docs` loads
- [ ] `npm run build` and `npm run lint` pass (in `frontend/`)
- [ ] Prediction and History work
- [ ] `docs/` updated
