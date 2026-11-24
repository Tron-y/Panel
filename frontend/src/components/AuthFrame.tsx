import { lazy, Suspense } from 'react'
import { ArrowDown, ArrowUpRight, AudioLines, MoveUpRight, ScanText, Sparkles } from 'lucide-react'
import './auth-frame.css'
import './auth-fold.css'
import AuthFoldScene from './AuthFoldScene'

// Load the decorative scene separately so the form can be used immediately.
const AuthBookScene = lazy(() => import('./AuthBookScene').catch(() => ({ default: () => <></> })))

export function BrandMark({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={`auth-brand-mark auth-brand-mark--${size}`} aria-hidden="true">
      <span />
      <span />
    </span>
  )
}

export function AuthFrame({
  children,
  formWidth = 'narrow',
  theme = 'paper'
}: {
  children: React.ReactNode
  formWidth?: 'narrow' | 'wide'
  theme?: 'paper' | 'fold'
}) {
  return (
    <div id={theme === 'fold' ? 'concept-fold' : undefined} className={`auth-experience auth-experience--${theme}${formWidth === 'wide' ? ' auth-experience--wide' : ''}`}>
      <div className="auth-world" aria-hidden="true">
        {theme === 'fold' ? <AuthFoldScene /> : (
          <>
            <div className="auth-world-orb" />
            <div className="auth-world-paper auth-world-paper--one" />
            <div className="auth-world-paper auth-world-paper--two" />
            <div className="auth-world-paper auth-world-paper--three" />
            <Suspense fallback={null}><AuthBookScene /></Suspense>
            <div className="auth-world-grain" />
          </>
        )}
      </div>

      {theme === 'fold' ? (
        <header className="fold-header">
          <div className="fold-brand" aria-label="Panel">
            <span className="fold-monogram" aria-hidden="true"><span /><span /><span /></span>
            <span>Panel</span>
          </div>
          <span className="fold-product">AI 简历与面试</span>
        </header>
      ) : <header className="auth-header">
        <div className="auth-brand" aria-label="Panel，AI 面试练习伙伴">
          <BrandMark />
          <span>Panel<span className="auth-brand-dot">.</span></span>
          <span className="auth-brand-divider" />
          <span className="auth-brand-description">你的 AI 面试练习伙伴</span>
        </div>
        <span className="auth-header-note"><span />为下一次机会，认真准备<ArrowUpRight aria-hidden="true" /></span>
      </header>}

      {theme === 'paper' && <div className="auth-editorial" aria-hidden="true">
        <span className="auth-editorial-kicker">EVERY STORY STARTS SOMEWHERE</span>
        <p>A new<br /><em>chapter.</em></p>
        <span className="auth-editorial-caption">翻开新的一页，<br />遇见更有准备的自己。</span>
        <div className="auth-editorial-rule"><span />01 — YOUR NEXT CHAPTER</div>
      </div>}

      {theme === 'paper' && <div className="auth-margin-note" aria-hidden="true">
        <Sparkles />
        <span>每一份经历<br />都值得被看见</span>
        <i />
        <small>LET YOUR POTENTIAL UNFOLD</small>
      </div>}

      {theme === 'fold' ? (
        <main className="fold-main"><div className="fold-login">{children}</div></main>
      ) : <main className="auth-form-container">
        <div className="auth-form-panel">
          {theme === 'paper' && <div className="auth-panel-corner" aria-hidden="true"><MoveUpRight /></div>}
          <div className="auth-form-content">{children}</div>
        </div>
      </main>}
      {theme === 'fold' && <div className="auth-fold-down" aria-hidden="true"><ArrowDown /></div>}

      {theme === 'paper' && <footer className="auth-footer">
          <span className="auth-footer-copyright">© {new Date().getFullYear()} Panel</span>
          <div className="auth-footer-capabilities" aria-label="平台能力">
            <span><ScanText aria-hidden="true" />简历批注</span>
            <i />
            <span><AudioLines aria-hidden="true" />模拟面试</span>
            <i />
            <span><Sparkles aria-hidden="true" />成长复盘</span>
          </div>
          <span className="auth-footer-hint"><span />移动鼠标，翻开你的可能</span>
        </footer>}
    </div>
  )
}
