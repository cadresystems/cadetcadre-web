import React, { useState } from 'react';
import { FieldError } from './FormBits';
import { ageOn, MIN_AGE } from './age';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// First step of sign-up: "When were you born?" It doesn't say what the
// answer is for until after it is given, so nobody is told which year to pick.
export function AgeQuestion({ onAnswer }) {
  const [date, setDate] = useState({ month: '', day: '', year: '' });
  const [error, setError] = useState('');
  const thisYear = new Date().getFullYear();
  const set = (k) => (e) => { setError(''); setDate((d) => ({ ...d, [k]: e.target.value })); };

  const submit = (e) => {
    e.preventDefault();
    const age = ageOn(date.year, date.month, date.day);
    if (age === null) { setError(date.month && date.day && date.year ? 'That date doesn\'t exist. Check the month and day.' : 'Choose the month, day and year.'); return; }
    onAnswer(age >= MIN_AGE ? 'ok' : 'under');
  };

  return (
    <form onSubmit={submit} noValidate className="cc-agegate">
      <fieldset className="cc-agegate__date" aria-describedby={error ? 'err-born' : 'born-note'}>
        <legend className="cc-label" style={{ marginBottom: 8 }}>When were you born?</legend>
        <div className="cc-agegate__row">
          <span className="cc-input">
            <select aria-label="Month" autoComplete="bday-month" value={date.month} onChange={set('month')} aria-invalid={error ? true : undefined}>
              <option value="">Month</option>
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
          </span>
          <span className="cc-input">
            <select aria-label="Day" autoComplete="bday-day" value={date.day} onChange={set('day')} aria-invalid={error ? true : undefined}>
              <option value="">Day</option>
              {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
            </select>
          </span>
          <span className="cc-input">
            <select aria-label="Year" autoComplete="bday-year" value={date.year} onChange={set('year')} aria-invalid={error ? true : undefined}>
              <option value="">Year</option>
              {Array.from({ length: 100 }, (_, i) => <option key={i} value={thisYear - i}>{thisYear - i}</option>)}
            </select>
          </span>
        </div>
      </fieldset>
      {error ? <FieldError id="err-born" msg={error} />
        : <small id="born-note" className="cc-hint" style={{ color: 'var(--muted)' }}>We only check your age. Your birth date isn't sent or saved.</small>}
      <button type="submit" className="cc-btn cc-btn--primary cc-btn--block">Continue</button>
    </form>
  );
}

export function UnderAge({ brandName, isClub }) {
  return (
    <>
      <h1 className="cc-h2">You can't create an account yet</h1>
      <p className="cc-body">
        You need to be {MIN_AGE} or older to sign up for {brandName}. We didn't save anything you entered.
      </p>
      <p className="cc-body">
        If your {isClub ? 'club' : 'unit'} needs you on {brandName}, ask {isClub ? 'your club\'s adviser' : 'your instructor'} to talk with your parent or guardian and contact us.
      </p>
    </>
  );
}
