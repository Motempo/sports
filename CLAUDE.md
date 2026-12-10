# Claude Code

## Commands

npm (`package-lock.json`). There is no `typecheck` script in `package.json`; CI typechecks with `npx tsc --noEmit`.

- Install: `npm ci`
- Typecheck: `npx tsc --noEmit`
- Lint: `npm run lint`
- Build: `npm run build`
- Test: `npm test`

## House rules

- Always open a pull request. Never push to `main`.
- When working from an issue, finish by opening a pull request with `gh pr create` that references the issue ("Closes #N"); never merge.
- Never commit secrets or `.env` values.
- Don't change auth or Clerk setup.
- Keep changes small and scoped to the ticket.
- Don't hardcode fake data.
