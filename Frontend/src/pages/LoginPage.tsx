import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DetentLogo } from '../components/DetentLogo';

export function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password.trim()) return;
    setSubmitted(true);
    setTimeout(() => navigate('/console'), 400);
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-gutter-md md:p-gutter-lg pt-20 md:pt-24 pb-gutter-lg bg-surface">
      <div className="w-full max-w-md bg-surface-container-lowest rounded-md border border-outline-variant p-gutter-lg md:p-gutter-xl shadow-sm md:shadow-md flex flex-col gap-gutter-md md:gap-gutter-lg">
        <div className="flex flex-col items-center text-center gap-gutter-sm">
          <DetentLogo className="w-10 h-10" />
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            Sign in to Detent
          </h1>
          <p className="font-body text-body-sm md:text-body-md text-on-surface-variant">
            Welcome back
          </p>
        </div>

        <button
          type="button"
          className="w-full inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-surface-container-lowest text-on-surface border border-outline-variant hover:bg-surface-container-low font-label text-label-md md:text-label-lg transition-colors duration-state-change cursor-pointer"
        >
          Continue with Google Workspace
        </button>

        <div className="flex items-center gap-gutter-sm">
          <div className="flex-1 h-px bg-outline-variant" />
          <span className="font-label text-label-sm text-on-surface-variant">OR</span>
          <div className="flex-1 h-px bg-outline-variant" />
        </div>

        {submitted ? (
          <div className="p-gutter-md rounded bg-success-container text-on-success-container font-body text-body-md text-center">
            Signed in as <span className="font-label">{email}</span>. Opening your Detent Console...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-sm md:gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <label htmlFor="login-email" className="font-label text-label-md text-on-surface">
                Work email
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="alex@acmefinancial.com"
                className="w-full rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-sm font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="login-password"
                  className="font-label text-label-md text-on-surface"
                >
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setResetSent(true)}
                  className="font-label text-label-sm text-on-surface-variant hover:text-on-surface cursor-pointer"
                >
                  <span className="md:hidden">Forgot?</span>
                  <span className="hidden md:inline">Forgot password?</span>
                </button>
              </div>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded border border-outline-variant bg-surface-container-lowest px-gutter-sm py-gutter-sm font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
              />
            </div>

            {resetSent && (
              <p className="font-body text-body-sm text-on-surface-variant bg-surface-container-low p-gutter-sm rounded border border-outline-variant">
                Enter your work email and contact your workspace admin or{' '}
                <Link to="/signup" className="text-primary underline">
                  request access
                </Link>{' '}
                to reset SSO credentials.
              </p>
            )}

            <button
              type="submit"
              className="w-full mt-gutter-xs md:mt-0 inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-lg transition-colors duration-state-change cursor-pointer"
            >
              Sign In
            </button>
          </form>
        )}

        <p className="text-center font-body text-body-sm text-on-surface-variant">
          New to Detent?{' '}
          <Link to="/signup" className="font-label text-label-md text-primary underline">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
