import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { StudioTenantContext } from '../types';
import {
  MASTER_ADMIN_EMAIL,
  signInWithStudioEmail,
  signUpNewStudio,
} from '../utils/supabaseSync';
import { StudioLogo } from './StudioLogo';

interface AuthScreenProps {
  onAuthenticated: (context?: StudioTenantContext) => void;
}

type AuthTab = 'login' | 'register';

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated }) => {
  const [tab, setTab] = useState<AuthTab>('login');
  const [studioName, setStudioName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  /**
   * Convenience helper for the platform developer:
   * pre-fills ONLY the developer login email and moves cursor focus to the password input.
   * Authentication always goes through Supabase Auth (`signInWithPassword`) with no hardcoded password.
   */
  const handleDeveloperQuickFill = () => {
    setTab('login');
    setEmail(MASTER_ADMIN_EMAIL);
    setErrorMsg(null);
    setInfoMsg(null);
    window.requestAnimationFrame(() => {
      passwordInputRef.current?.focus();
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setInfoMsg(null);

    if (tab === 'login') {
      setSubmitting(true);
      const res = await signInWithStudioEmail(email, password);
      setSubmitting(false);

      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      onAuthenticated();
      return;
    }

    if (!studioName.trim()) {
      setErrorMsg('Введите название вашей дизайн-студии.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Пароль должен содержать минимум 6 символов.');
      return;
    }

    setSubmitting(true);
    const res = await signUpNewStudio({
      studioName: studioName.trim(),
      email: email.trim(),
      password,
    });
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    if (res.requiresEmailConfirmation) {
      setInfoMsg(
        `Аккаунт создан! Отправили письмо на ${email.trim()} для подтверждения адреса. После подтверждения войдите во вкладке «Вход в студию» — рабочее пространство «${studioName.trim()}» настроится автоматически.`
      );
      setTab('login');
      setPassword('');
      return;
    }

    onAuthenticated(res.context);
  };

  return (
    <div className="safe-top safe-bottom flex min-h-screen flex-col items-center justify-center bg-[#F4F6F8] px-4 py-10 text-[#0F172A]">
      <div className="w-full max-w-[440px]">
        {/* Architectural Monochrome Header */}
        <div className="mb-7 flex flex-col items-center text-center">
          <StudioLogo />
          <p className="mt-3 text-xs font-medium tracking-[0.06em] uppercase text-[#64748B]">
            Облачная платформа для дизайн-студий
          </p>
        </div>

        {/* Main Monochrome Auth Card */}
        <div className="rounded-[24px] border border-[#CBD5E1]/90 bg-white p-6 shadow-[0_24px_60px_-28px_rgba(15,23,42,0.18)] sm:p-8">
          {/* Segmented Mode Tabs */}
          <div
            className="grid grid-cols-2 gap-1 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] p-1"
            role="tablist"
            aria-label="Авторизация в студии"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'login'}
              onClick={() => switchTab('login')}
              className={`min-h-[38px] rounded-full px-3 text-xs font-semibold transition-all ${
                tab === 'login'
                  ? 'bg-[#0F172A] text-white shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Вход в студию
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'register'}
              onClick={() => switchTab('register')}
              className={`min-h-[38px] rounded-full px-3 text-xs font-semibold transition-all ${
                tab === 'register'
                  ? 'bg-[#0F172A] text-white shadow-xs'
                  : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              Новая студия
            </button>
          </div>

          <div className="mt-6">
            <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
              {tab === 'login' ? 'Вход в рабочее пространство' : 'Регистрация новой студии'}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
              {tab === 'login'
                ? 'Введите корпоративный email и пароль для доступа к проектам, кассе и КП вашей студии.'
                : 'Создайте изолированную базу данных для вашей студии с индивидуальным брендингом и правами команды.'}
            </p>
          </div>

          {infoMsg && (
            <div
              role="status"
              className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#0D9488]/30 bg-[#F0FDFA] p-3.5 text-xs leading-relaxed text-[#0F766E]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
              <span>{infoMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] p-3.5 text-xs leading-relaxed text-[#BE123C]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E11D48]" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {tab === 'register' && (
              <div>
                <label
                  htmlFor="auth-studio-name"
                  className="mb-1.5 block text-xs font-semibold text-[#1E293B]"
                >
                  Название студии
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    id="auth-studio-name"
                    type="text"
                    required
                    autoComplete="organization"
                    value={studioName}
                    onChange={(e) => setStudioName(e.target.value)}
                    placeholder="Например: ATELIER FORMA"
                    className="h-11 w-full rounded-xl border border-[#CBD5E1] bg-white pr-3.5 pl-10 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-semibold text-[#1E293B]"
                >
                  Email
                </label>
                {tab === 'login' && (
                  <button
                    type="button"
                    onClick={handleDeveloperQuickFill}
                    className="inline-flex items-center gap-1 rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-0.5 text-[10px] font-semibold text-[#334155] transition-colors hover:border-[#0F172A] hover:bg-[#0F172A] hover:text-white"
                    title="Подставить логин разработчика и перейти к вводу пароля"
                  >
                    <Terminal className="h-3 w-3 shrink-0" />
                    <span>Вход разработчика</span>
                  </button>
                )}
              </div>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="director@yourstudio.ru"
                  className="h-11 w-full rounded-xl border border-[#CBD5E1] bg-white pr-3.5 pl-10 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-xs font-semibold text-[#1E293B]"
              >
                Пароль
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  ref={passwordInputRef}
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tab === 'login' ? '••••••••' : 'Минимум 6 символов'}
                  className="h-11 w-full rounded-xl border border-[#CBD5E1] bg-white pr-11 pl-10 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/10 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                  aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#0F172A] px-5 text-sm font-semibold text-white transition-all hover:bg-[#1E293B] disabled:opacity-60"
            >
              <span>
                {submitting
                  ? tab === 'login'
                    ? 'Выполняется вход...'
                    : 'Создаём рабочее пространство...'
                  : tab === 'login'
                  ? 'Войти в студию'
                  : 'Зарегистрировать студию'}
              </span>
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-center gap-2 border-t border-[#E2E8F0] pt-4 text-[11px] text-[#64748B]">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#0F172A]" />
            <span>Данные каждой студии строго изолированы по studio_id</span>
          </div>
        </div>
      </div>
    </div>
  );
};
