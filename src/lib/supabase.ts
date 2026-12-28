import { dataRpc } from './data.functions'

/**
 * Compatibility layer mirroring StarkGym's `supabase.ts` shim.
 * Every `rpc(...)` call is routed through `dataRpc` to Google Sheets on the server.
 */
export async function rpc<T = unknown>(
  fn: string,
  args: Record<string, unknown> = {},
  token?: string,
): Promise<{ data: T | null; error: { message: string } | null }> {
  try {
    const result = await dataRpc({ data: { fn, args, token } })
    return { data: result as T, error: null }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'حدث خطأ غير متوقع في الاتصال بالسيرفر.'
    return { data: null, error: { message } }
  }
}

export const supabase = { rpc }
