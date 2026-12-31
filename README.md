# Node.js Agent Demo

A personal portfolio website served by a small Node.js HTTP server, with no third-party runtime dependencies.

## Requirements

- Node.js 18 or newer

## Run

```sh
npm start
```

For automatic restarts while editing:

```sh
npm run dev
```

The server listens on port `3000` by default. Set `PORT` to use another port.

- `GET /` serves the personal homepage in `public/`.
- `GET /health` returns `{"status":"ok"}`.
- `POST /api/contact` validates and stores contact form messages in `data/messages.jsonl`.

The contact endpoint accepts JSON with `name`, `email`, and `message` fields. It limits each IP address to three submissions per ten minutes and rejects malformed or oversized input. Submitted messages stay local and are excluded from Git.

Replace the sample name, email, introduction, skills, and project details in `public/index.html` with your own information.
