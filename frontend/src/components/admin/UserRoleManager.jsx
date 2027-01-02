import { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Loader2,
  Search,
  ShieldCheck,
  TriangleAlert,
  UserCog,
  UserRound,
} from 'lucide-react'
import api from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { useLanguage } from '../../context/LanguageContext'

function describeError(error, t) {
  const status = error?.response?.status
  const detail = error?.response?.data?.detail
  const code = detail && typeof detail === 'object' ? detail.code : undefined
  if (code === 'cannot_change_own_role') return t('admin.roleManager.errors.ownRole')
  if (code === 'user_not_found') return t('admin.roleManager.errors.notFound')
  if (status === 403) return t('admin.roleManager.errors.forbidden')
  if (status === 401) return t('admin.roleManager.errors.unauthorized')
  if (!error?.response) return t('admin.roleManager.errors.network')
  return t('admin.roleManager.errors.generic')
}

export default function UserRoleManager() {
  const { user: currentUser } = useAuth()
  const { t } = useLanguage()
  const [emailQuery, setEmailQuery] = useState('')
  const [appliedQuery, setAppliedQuery] = useState('')
  const [users, setUsers] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [updatingId, setUpdatingId] = useState(null)
  const [searchNonce, setSearchNonce] = useState(0)

  // Load the account list on mount, on each search and when the language changes.
  useEffect(() => {
    let active = true
    const fetchUsers = async () => {
      try {
        const { data } = await api.get('/admin/users', {
          params: appliedQuery ? { email: appliedQuery } : {},
        })
        if (!active) return
        setUsers(Array.isArray(data?.users) ? data.users : [])
        setTotal(Number(data?.total) || 0)
        setError('')
      } catch (err) {
        if (!active) return
        setUsers([])
        setTotal(0)
        setError(describeError(err, t))
      } finally {
        if (active) setLoading(false)
      }
    }
    fetchUsers()
    return () => {
      active = false
    }
  }, [appliedQuery, searchNonce, t])

  const handleSearch = (event) => {
    event.preventDefault()
    setFeedback(null)
    setError('')
    setLoading(true)
    setAppliedQuery(emailQuery.trim())
    setSearchNonce((value) => value + 1)
  }

  const handleRoleChange = async (account, nextRole) => {
    setFeedback(null)
    setUpdatingId(account.id)
    try {
      const { data } = await api.patch(`/admin/users/${account.id}/role`, {
        role: nextRole,
      })
      setUsers((previous) =>
        previous.map((item) => (item.id === data.id ? data : item)),
      )
      setFeedback({
        type: 'success',
        text: t('admin.roleManager.updated', {
          email: data.email,
          role: data.role === 'admin' ? t('common.admin') : t('common.user'),
        }),
      })
    } catch (err) {
      setFeedback({ type: 'error', text: describeError(err, t) })
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <section
      className="glass-panel mt-5 p-5 sm:p-6 lg:p-7"
      aria-labelledby="admin-role-manager-title"
      data-role="user-role-manager"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="icon-tile h-10 w-10 text-teal-700">
            <UserCog size={19} aria-hidden="true" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-700/80">
              {t('admin.roleManager.eyebrow')}
            </p>
            <h2
              id="admin-role-manager-title"
              className="mt-1 font-display text-xl font-bold tracking-tight text-ink-950 sm:text-2xl"
            >
              {t('admin.roleManager.title')}
            </h2>
          </div>
        </div>
        <span className="neu-raised-sm inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-800">
          <ShieldCheck size={11} aria-hidden="true" />
          {t('admin.roleManager.badge')}
        </span>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-ink-600">
        {t('admin.roleManager.note')}
      </p>

      <form onSubmit={handleSearch} className="mt-5 flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1">
          <label htmlFor="admin-user-email-search" className="field-label">
            {t('admin.roleManager.searchLabel')}
          </label>
          <input
            id="admin-user-email-search"
            type="search"
            value={emailQuery}
            onChange={(event) => setEmailQuery(event.target.value)}
            placeholder={t('admin.roleManager.searchPlaceholder')}
            autoComplete="off"
            className="input-field min-h-[44px] py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="btn btn-primary min-h-[44px] shrink-0 px-5 text-sm disabled:opacity-60"
        >
          {loading ? (
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          ) : (
            <Search size={16} aria-hidden="true" />
          )}
          {t('admin.roleManager.searchButton')}
        </button>
      </form>

      {feedback ? (
        <p
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={
            feedback.type === 'error'
              ? 'mt-4 flex items-start gap-2 rounded-xl border border-rose-600/25 bg-rose-600/[0.07] px-3 py-2.5 text-xs leading-relaxed text-rose-800'
              : 'mt-4 flex items-start gap-2 rounded-xl border border-emerald-600/25 bg-emerald-600/[0.07] px-3 py-2.5 text-xs leading-relaxed text-emerald-800'
          }
        >
          {feedback.type === 'error' ? (
            <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-xl border border-rose-600/25 bg-rose-600/[0.07] px-3 py-2.5 text-xs leading-relaxed text-rose-800"
        >
          <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-600">
        <span>{t('admin.roleManager.resultsCount', { shown: users.length, total })}</span>
        {appliedQuery ? (
          <span>{t('admin.roleManager.filteredBy', { query: appliedQuery })}</span>
        ) : null}
      </div>

      {loading ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-ink-600" role="status">
          <Loader2 size={15} className="animate-spin" aria-hidden="true" />
          {t('admin.roleManager.loading')}
        </p>
      ) : users.length === 0 && !error ? (
        <div className="neu-inset mt-4 rounded-2xl border border-dashed border-ink-950/15 px-4 py-6 text-center">
          <p className="text-sm font-semibold text-ink-900">
            {t('admin.roleManager.emptyTitle')}
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-600">
            {t('admin.roleManager.emptyText')}
          </p>
        </div>
      ) : (
        <ul className="mt-3 space-y-3">
          {users.map((account) => {
            const isSelf = currentUser?.id === account.id
            const isAdmin = account.role === 'admin'
            const nextRole = isAdmin ? 'user' : 'admin'
            const busy = updatingId === account.id
            return (
              <li
                key={account.id}
                data-user-id={account.id}
                data-user-role={account.role}
                className="neu-inset flex flex-col gap-3 rounded-2xl border border-white/50 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="break-words font-display text-[15px] font-bold leading-snug text-ink-950">
                      {account.name}
                    </p>
                    <span
                      className={
                        isAdmin
                          ? 'neu-raised-sm rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-800'
                          : 'neu-raised-sm rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink-700'
                      }
                    >
                      {isAdmin ? t('common.admin') : t('common.user')}
                    </span>
                    {isSelf ? (
                      <span className="neu-raised-sm rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-brand-800">
                        {t('admin.roleManager.you')}
                      </span>
                    ) : null}
                    {!account.email_verified ? (
                      <span className="neu-raised-sm rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-ink-600">
                        {t('admin.roleManager.unverified')}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 break-all text-xs text-ink-600">{account.email}</p>
                </div>
                <div className="w-full shrink-0 sm:w-auto">
                  {isSelf ? (
                    <p className="text-[11px] leading-relaxed text-ink-600">
                      {t('admin.roleManager.selfHint')}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleRoleChange(account, nextRole)}
                      disabled={busy || updatingId !== null}
                      className={
                        isAdmin
                          ? 'btn btn-secondary min-h-[44px] w-full px-4 text-xs disabled:opacity-60 sm:w-auto'
                          : 'btn btn-primary min-h-[44px] w-full px-4 text-xs disabled:opacity-60 sm:w-auto'
                      }
                    >
                      {busy ? (
                        <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                      ) : isAdmin ? (
                        <UserRound size={14} aria-hidden="true" />
                      ) : (
                        <ShieldCheck size={14} aria-hidden="true" />
                      )}
                      {isAdmin
                        ? t('admin.roleManager.demote')
                        : t('admin.roleManager.promote')}
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
