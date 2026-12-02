export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    ok: true,
    game: 'LEONIDA VI: Vice Online',
    region: process.env.VERCEL_REGION || 'local-vice',
    serverTime: Date.now(),
    defaultLobby: 'leonida-vice-global',
  });
}
