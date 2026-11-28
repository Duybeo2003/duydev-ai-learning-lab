import { handle, type Env } from './handler.ts'

/** Điểm vào của Cloudflare Worker. Logic nằm ở handler.ts (test được bằng SQLite của Node). */
export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return handle(request, env)
  },
}
