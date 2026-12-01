import type { Request, Response } from 'express';

export default function handler(_req: Request, res: Response) {
  // Simple health check indicating that the backend is up and using Supabase
  res.status(200).json({ ok: true, engine: 'supabase' });
}
