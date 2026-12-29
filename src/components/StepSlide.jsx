// src/components/StepSlide.jsx
//
// The moving part of a multi-step flow. Going forward the new step comes in
// from the right, going back it comes in from the left, so the direction on
// screen matches the direction of travel. `step` is the step's position (a
// number that goes up as the person moves on).
//
//   <StepSlide step={index}>{body}</StepSlide>
//
// Only the step slides: keep headers, progress dots and pinned action bars
// outside it. The first step shown doesn't animate. The motion itself is
// .cc-slide in src/index.css (a shorter slide with Reduce Motion on).

import React, { useState } from 'react';

export default function StepSlide({ step, className = '', children }) {
  const [shown, setShown] = useState({ step, dir: '' });
  let { dir } = shown;
  if (shown.step !== step) {
    dir = step > shown.step ? 'forward' : 'back';
    setShown({ step, dir });
  }
  return (
    <div key={step} className={`cc-slide ${className}`} data-dir={dir || undefined}>
      {children}
    </div>
  );
}
