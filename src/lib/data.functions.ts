import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

const rpcInputSchema = z.object({
  fn: z.string().min(1),
  args: z.record(z.unknown()).optional().default({}),
  token: z.string().optional(),
})

export type RpcRequest = z.infer<typeof rpcInputSchema>

/**
 * Single server RPC gateway routing all client data requests to store.server.ts
 * (backed by Google Sheets ID 11wD66leFFJXxKGpgoeVp2y3VUdrOu0aZm4OgVxlLowc,
 * with local JSON fallback when Sheets credentials are not set).
 */
export const dataRpc = createServerFn({ method: 'POST' })
  .validator((input: unknown) => rpcInputSchema.parse(input))
  .handler(async ({ data }): Promise<any> => {
    const store = await import('./store.server')
    const { fn, args, token } = data

    switch (fn) {
      // Member auth & tracking
      case 'verify_member_code':
        return store.verifyMemberCode(String(args.code ?? ''))
      case 'restore_member_session':
        return store.restoreMemberSession(token ?? String(args.token ?? ''))
      case 'get_member_meal_logs':
        return store.getMemberMealLogs(String(args.member_code ?? ''), Number(args.limit ?? 100))
      case 'get_member_today_totals':
        return store.getMemberTodayTotals(String(args.member_code ?? ''))
      case 'get_member_weight_logs':
        return store.getMemberWeightLogs(String(args.member_code ?? ''))
      case 'upsert_member_weight':
        return store.upsertMemberWeight(String(args.member_code ?? ''), Number(args.weight_kg))

      // Admin auth & settings
      case 'login_admin':
        return store.loginAdmin(String(args.passcode ?? ''), args.username ? String(args.username) : undefined)
      case 'restore_admin_session':
        return store.restoreAdminSession(token ?? String(args.token ?? ''))
      case 'change_own_passcode':
        return store.changeOwnPasscode(
          token ?? '',
          String(args.current_passcode ?? ''),
          String(args.new_passcode ?? ''),
        )

      // Analytics
      case 'get_admin_analytics':
        return store.getAdminAnalytics(token ?? '', {
          fromDate: args.from_date ? String(args.from_date) : undefined,
          toDate: args.to_date ? String(args.to_date) : undefined,
          memberCode: args.member_code ? String(args.member_code) : undefined,
          status:
            args.status === 'success' || args.status === 'error' || args.status === 'all'
              ? args.status
              : 'all',
          page: args.page ? Number(args.page) : 1,
          pageSize: args.page_size ? Number(args.page_size) : 50,
          exportAll: Boolean(args.export_all),
        })

      // Members management
      case 'list_members':
        return store.listMembers(token ?? '')
      case 'upsert_member':
        return store.upsertMember(token ?? '', {
          id: args.id ? String(args.id) : undefined,
          code: String(args.code ?? ''),
          member_name: String(args.member_name ?? ''),
          phone: String(args.phone ?? ''),
          subscription_start_date: String(args.subscription_start_date ?? ''),
          subscription_end_date: String(args.subscription_end_date ?? ''),
          subscription_type:
            args.subscription_type === '3 شهور' || args.subscription_type === 'سنة'
              ? args.subscription_type
              : 'شهر',
          is_active: Boolean(args.is_active),
        })
      case 'renew_member_subscription':
        return store.renewMemberSubscription(
          token ?? '',
          String(args.member_id ?? ''),
          args.subscription_type === '3 شهور' || args.subscription_type === 'سنة'
              ? args.subscription_type
              : 'شهر',
        )
      case 'toggle_member_active':
        return store.toggleMemberActive(token ?? '', String(args.member_id ?? ''))
      case 'delete_member':
        return store.deleteMember(token ?? '', String(args.member_id ?? ''))

      // Alerts & Backups
      case 'get_alerts_and_backups':
        return store.getAlertsAndBackups(token ?? '', args.auto_backup !== false)
      case 'create_manual_backup':
        return store.createManualBackup(token ?? '', args.label ? String(args.label) : undefined)
      case 'restore_backup':
        return store.restoreBackup(token ?? '', String(args.stamp ?? ''))

      // Audit logs
      case 'list_audit_logs':
        return store.listAuditLogs(token ?? '', Number(args.limit ?? 300))

      // Admins management
      case 'list_admins':
        return store.listAdmins(token ?? '')
      case 'upsert_admin':
        return store.upsertAdmin(token ?? '', {
          id: args.id ? String(args.id) : undefined,
          username: String(args.username ?? ''),
          display_name: String(args.display_name ?? ''),
          role:
            args.role === 'owner' || args.role === 'full' || args.role === 'readonly'
              ? args.role
              : 'readonly',
          is_active: Boolean(args.is_active),
          passcode: args.passcode ? String(args.passcode) : undefined,
        })
      case 'delete_admin':
        return store.deleteAdmin(token ?? '', String(args.admin_id ?? ''))

      // Workout tabs prep
      case 'ensure_workout_tabs':
        return store.provisionWorkoutTabs(token ?? '')

      default:
        throw new Error(`Unknown RPC function: ${fn}`)
    }
  })
