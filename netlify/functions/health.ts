export default async (_req: Request): Promise<Response> => {
  return Response.json({ ok: true });
};

export const config = { path: "/api/health" };
