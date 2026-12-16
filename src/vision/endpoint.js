export const hosted =
  ['vision-mr.lizi-hamster.pages.dev', 'lizi-hamster.pages.dev', 'lizi.owonai.top'].includes(
    location.hostname,
  ) && location.protocol === 'https:'
export const endpoint = hosted
  ? '/api/vision'
  : location.origin === 'http://localhost:5173'
    ? 'http://127.0.0.1:5188/api/vision'
    : null
