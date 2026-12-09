import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';

interface AuthPlaceholderPageProps {
  mode: 'login' | 'signup';
}

export function AuthPlaceholderPage({ mode }: AuthPlaceholderPageProps) {
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const isLogin = mode === 'login';

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitted(true);
  }

  return (
    <div className="pt-24 pb-section px-gutter-md md:px-gutter-xl min-h-[75vh] flex items-center justify-center">
      <div className="w-full max-w-md p-gutter-lg md:p-gutter-xl rounded-lg bg-surface-container-lowest border border-outline-variant shadow-sm flex flex-col gap-gutter-md">
        <div className="flex items-center gap-gutter-sm">
          <img
            src="/images/logoD.jpg"
            alt="Detent logo"
            className="w-8 h-8 rounded object-cover border border-outline-variant"
          />
          <span className="font-headline text-title-lg text-on-surface">Detent</span>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface">
            {isLogin ? 'Log in to Detent' : 'Request enterprise access'}
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            {isLogin
              ? 'Sign in with your enterprise SSO or work email to open the Detent console.'
              : 'Request early access to run Detent in shadow or enforcement mode alongside your existing APIs.'}
          </p>
        </div>

        {submitted ? (
          <div className="p-gutter-md rounded bg-success-container text-on-success-container font-body text-body-md">
            {isLogin
              ? `Sign-in link dispatched to ${email}.`
              : `Access request received for ${email}. Our solutions engineering team will follow up shortly.`}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Work email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="px-gutter-md py-gutter-sm rounded bg-surface text-on-surface border border-outline-variant font-body text-body-md"
              />
            </label>
            <button
              type="submit"
              className="w-full px-gutter-md py-gutter-sm rounded bg-primary text-on-primary hover:bg-primary-container font-label text-label-lg transition-colors duration-state-change cursor-pointer"
            >
              {isLogin ? 'Continue with Email' : 'Request Access'}
            </button>
          </form>
        )}

        <div className="pt-gutter-sm border-t border-outline-variant flex items-center justify-between font-body text-body-sm text-on-surface-variant">
          <Link to="/" className="underline hover:text-on-surface">
            Back to Home
          </Link>
          <Link
            to={isLogin ? '/signup' : '/login'}
            className="underline hover:text-on-surface"
          >
            {isLogin ? 'Request access' : 'Already have an account?'}
          </Link>
        </div>
      </div>
    </div>
  );
}
