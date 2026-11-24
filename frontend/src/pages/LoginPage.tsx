import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowUpRight,
  CircleExclamationPoint,
  LoaderCircle,
  ShieldCheck,
  TriangleExclamationPoint,
} from 'lucide-react'
import { authApi } from '@/api/auth'
import { ApiError, setToken } from '@/api/client'
import { AuthFrame } from '@/components/AuthFrame'

export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation() as { state?: { from?: string } }

  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [capsOn, setCapsOn] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const usernameRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (loading) return
    if (!username.trim()) {
      setError('请输入用户名')
      usernameRef.current?.focus()
      return
    }
    if (!password) {
      setError('请输入密码')
      passwordRef.current?.focus()
      return
    }
    setLoading(true)
    setError(null)
    try {
      const result = await authApi.login(username.trim(), password)
      setToken(result.accessToken)
      navigate(location.state?.from || '/', { replace: true })
    } catch (err) {
      // 公共 client 把 401 统一叫「登录已过期」，在登录页要改成用户能理解的提示
      setError(
        err instanceof ApiError && err.code === 'UNAUTHORIZED'
          ? '用户名或密码不正确'
          : err instanceof Error
            ? err.message
            : '登录失败'
      )
    } finally {
      setLoading(false)
    }
  }

  const inputClass = 'auth-login-input'

  return (
    <AuthFrame theme="fold">
      <div className="auth-login-heading fold-intro">
        <div className="auth-login-eyebrow">欢迎回到 Panel</div>
        <h1>让下一次面试，<br />从容开始。</h1>
      </div>

      <form onSubmit={submit} className="auth-login-form" noValidate>
        <label className="group block fold-field">
          <span className="auth-login-label">用户名</span>
          <div className="relative">
            <input
              ref={usernameRef}
              value={username}
              onChange={event => {
                setUsername(event.target.value)
                if (error) setError(null)
              }}
              className={inputClass}
              autoComplete="username"
              placeholder="输入用户名"
              aria-label="用户名"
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
              ref={passwordRef}
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={event => {
                setPassword(event.target.value)
                if (error) setError(null)
              }}
              onKeyUp={event => setCapsOn(event.getModifierState?.('CapsLock') ?? false)}
              onBlur={() => setCapsOn(false)}
              className={`${inputClass} pr-11`}
              autoComplete="current-password"
              placeholder="请输入密码"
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

        <button
          type="submit"
          disabled={loading}
          className="auth-login-submit group fold-submit"
        >
          {loading ? (
            <>
              <LoaderCircle className="h-4 w-4 animate-spin" />
              正在登录…
            </>
          ) : (
            <>
              登录
              <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </>
          )}
        </button>
      </form>

      <div className="auth-login-register">
        <span>还没有账号？</span>
        <Link
          to="/register"
        >
          创建账号<ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>

      <div className="auth-login-divider" aria-hidden="true" />
      <div className="auth-login-assurance">
        <ShieldCheck className="h-3.5 w-3.5" />
        也可以由管理员统一开通后直接登录
      </div>
    </AuthFrame>
  )
}
