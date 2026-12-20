import { useState } from 'react'
import Logo from '../ui/Logo'

/** First open ever: ask for a name, then greet them by it. */
export default function Onboarding({ onDone }: { onDone: (name: string) => void }) {
  const [step, setStep] = useState<'name' | 'welcome'>('name')
  const [name, setName] = useState('')
  const clean = name.trim().replace(/\s+/g, ' ').slice(0, 40)
  return (
    <main className="onboard">
      {step === 'name' ? (
        <form className="onboard-card" onSubmit={(e) => { e.preventDefault(); if (clean) setStep('welcome') }}>
          <Logo size={64} animate />
          <h1 className="ob-greet"><span className="ob-hi">Hi there!</span> <span className="ob-ask">What should we call you?</span></h1>
          <label className="sr-only" htmlFor="ob-name">Your name</label>
          <input id="ob-name" autoFocus autoComplete="given-name" placeholder="Your first name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          <button className="btn btn-primary" disabled={!clean}>Continue</button>
          <button type="button" className="onboard-skip" onClick={() => onDone('')}>Skip for now</button>
        </form>
      ) : (
        <section className="onboard-card onboard-welcome" aria-live="polite">
          <Logo size={72} animate />
          <h1>Welcome, {clean}.</h1>
          <p className="muted">Let’s make what you learn stick. Import a deck or write your own cards whenever you’re ready.</p>
          <button className="btn btn-primary" autoFocus onClick={() => onDone(clean)}>Open Memora</button>
        </section>
      )}
    </main>
  )
}
