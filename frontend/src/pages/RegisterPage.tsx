import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowUpRight, CircleExclamationPoint, LoaderCircle, ShieldCheck, TriangleExclamationPoint } from 'lucide-react'
import { authApi } from '@/api/auth'
import { ApiError, setToken } from '@/api/client'
import { AuthFrame } from '@/components/AuthFrame'

/** 账号：字母/数字/下划线/连字符，3–32 位。 */
const USERNAME_PATTERN = /^[A-Za-z0-9_-]{3,32}$/

/** 由账号派生工作区标识：小写字母/数字/连字符，首尾必须是字母或数字。 */
function deriveTenantCode(username: string): string {
  const base = username.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  if (base.length >= 3) return base.slice(0, 64)
  const suffix = Math.random().toString(36).slice(2, 8)
  return `ws-${(base || 'user')}-${suffix}`.slice(0, 64)
}

export default function RegisterPage() {
  const navigate = useNavigate()

  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [capsOn, setCapsOn] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const usernameRef = useRef<HTMLInputElement>(null)

  function clearError() {
    if (error) setError(null)
  }

  function validate(): string | null {
    const name = username.trim()
    if (!name) return '请输入账号'
    if (!USERNAME_PATTERN.test(name)) return '账号用 3–32 位字母、数字、下划线或连字符'
    if (!password) return '请输入密码'
    if (password.length < 8) return '密码至少 8 位'
    if (password.length > 72) return '密码不要超过 72 位'
    return null
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (loading) return
    const problem = validate()
    if (problem) {
      setError(problem)
      return
    }
    setLoading(true)
    setError(null)
    const name = username.trim()
    try {
      // 注册只要账号密码：邮箱、工作区名等由前端按规则派生，用户不用填
      const result = await authApi.register({
        tenantCode: deriveTenantCode(name),
        tenantName: `${name} 的工作区`.slice(0, 128),
        email: `${name}@panel.local`,
        password,
        displayName: name
      })
      setToken(result.accessToken)
      navigate('/', { replace: true })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'CONFLICT') {
        setError('这个账号已经被占用了，换一个再试')
      } else if (err instanceof ApiError && err.code === 'VALIDATION_FAILED') {
        setError('账号或密码不符合要求，密码至少 8 位')
      } else {
        setError(err instanceof Error ? err.message : '注册失败，稍后再试')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthFrame theme="fold">
      <div className="auth-login-heading fold-intro">
        <div className="auth-login-eyebrow">加入 Panel</div>
        <h1>开一个账号，<br />开始练习。</h1>
      </div>

      <form onSubmit={submit} className="auth-login-form" noValidate>
        <label className="group block fold-field">
          <span className="auth-login-label">账号</span>
          <div className="relative">
            <input
              ref={usernameRef}
              value={username}
              onChange={event => {
                setUsername(event.target.value)
                clearError()
              }}
              className="auth-login-input"
              autoComplete="username"
              placeholder="3–32 位字母、数字、下划线"
              aria-label="账号"
              autoFocus
            />
          </div>
        </label>

        <label className="group block fold-field fold-password-field">
          <span className="auth-login-label flex items-center justify-between">
            密码
            {capsOn && (
              <span className="auth-login-caps-lock inline-flex items-center gap-1 text-[11px] font-normal text-amber-600">
                <TriangleExclamationPoint className="h-3 w-3" />
                大写锁定已开启
              </span>
            )}
          </span>
          <div className="relative fold-password-wrap">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={event => {
                setPassword(event.target.value)
                clearError()
              }}
              onKeyUp={event => setCapsOn(event.getModifierState?.('CapsLock') ?? false)}
              onBlur={() => setCapsOn(false)}
              className="auth-login-input pr-11"
              autoComplete="new-password"
              placeholder="至少 8 位"
              aria-label="密码"
              aria-invalid={Boolean(error)}
            />
            <button
              type="button"
              onClick={() => setShowPassword(value => !value)}
              aria-label={showPassword ? '隐藏密码' : '显示密码'}
              aria-pressed={showPassword}
              className="auth-fold-password-toggle absolute right-0 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-slate-500"
            >
              {showPassword ? '隐藏' : '显示'}
            </button>
          </div>
        </label>

        {error && (
          <div
            key={error}
            role="alert"
            className="flex animate-shake items-start gap-2.5 rounded-xl border border-rose-100 bg-rose-50/80 px-3.5 py-2.5 text-[12px] leading-relaxed text-rose-600"
          >
            <CircleExclamationPoint className="mt-px h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button type="submit" disabled={loading} className="auth-login-submit group fold-submit">
          {loading ? (
            <>
              <LoaderCircle className="h-4 w-4 animate-spin" />
              正在创建…
            </>
          ) : (
            <>
              创建账号
              <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </>
          )}
        </button>
      </form>

      <div className="auth-login-register">
        <span>已经有账号？</span>
        <Link to="/login">
          去登录<ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>

      <div className="auth-login-divider" aria-hidden="true" />
      <div className="auth-login-assurance">
        <ShieldCheck className="h-3.5 w-3.5" />
        账号即登录名，注册后立即进入工作台
      </div>
    </AuthFrame>
  )
}
