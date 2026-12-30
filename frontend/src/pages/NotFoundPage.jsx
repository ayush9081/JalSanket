import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Compass } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'

export default function NotFoundPage() {
  const { t } = useLanguage()
  const { user } = useAuth()

  return (
    <section className="section-shell flex min-h-[62vh] flex-col items-center justify-center py-16 text-center sm:py-24">
      <div className="relative mb-7">
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-brand-600/20 blur-3xl"
        />
        <div className="glass-card relative grid h-24 w-24 place-items-center rounded-3xl text-brand-700">
          <Compass size={40} aria-hidden="true" />
        </div>
      </div>
      <p className="font-display text-6xl font-extrabold leading-none tracking-tight text-ink-950/10 sm:text-8xl">
        {t('notFound.eyebrow')}
      </p>
      <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-ink-950 sm:text-4xl">
        {t('notFound.title')}
      </h1>
      <p className="section-copy mx-auto mt-4 max-w-xl">{t('notFound.description')}</p>
      <div className="mt-7 flex w-full flex-col gap-3 min-[440px]:w-auto min-[440px]:flex-row">
        <Link to="/" className="btn btn-secondary w-full px-5 min-[440px]:w-auto">
          <ArrowLeft size={16} aria-hidden="true" />
          {t('notFound.home')}
        </Link>
        <Link
          to={user ? '/dashboard' : '/login'}
          className="btn btn-primary w-full px-5 min-[440px]:w-auto"
        >
          {t('notFound.dashboard')}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}
